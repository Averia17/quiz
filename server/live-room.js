import { randomInt, randomUUID } from 'node:crypto';
import { networkInterfaces } from 'node:os';
import { answerOutcome, correctAnswer, getAnswerMode } from '../src/answers.js';

const maximumBankBytes = 128 * 1024 * 1024;
const mediaTypes = /^(?:image\/(?:avif|gif|jpeg|png|webp)|video\/(?:mp4|webm)|audio\/(?:mpeg|ogg|mp4|wav|webm|opus|x-m4a|x-wav))$/i;

export function isLocal(request) {
  const address = request.socket.remoteAddress;
  return ['::1', '127.0.0.1', '::ffff:127.0.0.1'].includes(address)
    && /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(request.headers.host ?? '');
}

function playerLinks(request) {
  const port = new URL(`http://${request.headers.host}`).port;
  const interfaces = Object.entries(networkInterfaces()).flatMap(([name, addresses]) =>
    (addresses ?? [])
      .filter(({ family, internal, address }) => family === 'IPv4' && !internal && !address.startsWith('169.254.'))
      .map(({ address }) => ({ name, address })),
  );
  const lan = interfaces.filter(({ name }) => !/virtual|vethernet|wsl|tailscale/i.test(name));
  return (lan.length ? lan : interfaces)
    .map(({ address }) => `http://${address}${port ? `:${port}` : ''}`);
}

function shuffledPositions(length) {
  const positions = Array.from({ length }, (_, index) => index);
  for (let index = positions.length - 1; index > 0; index--) {
    const other = randomInt(index + 1);
    [positions[index], positions[other]] = [positions[other], positions[index]];
  }
  return positions;
}

function prepareQuestion(question, media) {
  function storeAttachment(attachment) {
    if (!attachment?.upload) return attachment;
    const { upload, ...rest } = attachment;
    const { type, base64 } = upload;
    if (!mediaTypes.test(type) || typeof base64 !== 'string') throw new Error('В квизе есть файл неподдерживаемого формата.');
    const key = randomUUID();
    media.set(key, { type, bytes: Buffer.from(base64, 'base64') });
    return { ...rest, source: `/api/live/media/${key}` };
  }

  const full = {
    ...question,
    media: storeAttachment(question.media),
    revealMedia: storeAttachment(question.revealMedia),
  };
  const { id, prompt, clue, section, roundIndex, roundCount, answers, pictureAnswers, media: attachment } = full;
  const mode = getAnswerMode(full);
  const visible = {
    id, prompt, clue, section, roundIndex, roundCount, mode,
    answers: mode === 'choice' ? answers : undefined,
    pictureAnswers: mode === 'choice' ? pictureAnswers : undefined,
    media: attachment?.revealAfterAnswer ? { kind: attachment.kind, revealAfterAnswer: true } : attachment,
  };
  if (mode === 'sequence') {
    const field = full.photoSequence?.length ? 'photoSequence' : 'chatSequence';
    const positions = shuffledPositions(full[field].length);
    visible[field] = positions.map((index) => {
      const { source, description, text } = full[field][index];
      return { source, description, text };
    });
    return { full, visible, positions };
  }
  if (mode === 'match') {
    const positions = shuffledPositions(full.matchPairs.length);
    visible.matchPairs = full.matchPairs.map(({ clue, photo }) => ({ clue, photo }));
    visible.matchOptions = positions.map((index) => full.matchPairs[index].answer);
    return { full, visible, positions };
  }
  return { full, visible };
}

function grade({ full, visible, positions }, input) {
  const translate = (order) => Array.isArray(order)
    ? order.map((index) => Number.isInteger(index) ? positions[index] : undefined)
    : null;
  const { picked, written, photoOrder, links } = input ?? {};
  const answer = { picked, written: typeof written === 'string' ? written.trim() : written };
  if (visible.mode === 'sequence') answer.photoOrder = translate(photoOrder);
  if (visible.mode === 'match') answer.links = translate(links);
  const outcome = answerOutcome(full, answer);
  return outcome ? {
    outcome,
    picked: visible.mode === 'choice' ? picked : undefined,
    written: ['open', 'caption'].includes(visible.mode) ? answer.written : undefined,
    photoOrder: visible.mode === 'sequence' ? photoOrder : undefined,
    links: visible.mode === 'match' ? links : undefined,
  } : null;
}

function send(response, status, value) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(value));
}

async function readJson(request, limit) {
  if (Number(request.headers['content-length']) > limit) throw new Error('Файлы квиза слишком большие для загрузки.');
  const pieces = [];
  let bytes = 0;
  for await (const piece of request) {
    bytes += piece.length;
    if (bytes > limit) throw new Error('Запрос слишком большой.');
    pieces.push(piece);
  }
  return JSON.parse(Buffer.concat(pieces).toString('utf8'));
}

function sendMedia(request, response, file) {
  if (!file) return send(response, 404, { error: 'Файл не найден.' });
  const { bytes, type } = file;
  const length = bytes.length;
  const headers = { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'X-Content-Type-Options': 'nosniff' };
  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.range ?? '');
  if (range && (range[1] || range[2])) {
    const start = range[1] ? Number(range[1]) : Math.max(0, length - Number(range[2]));
    const end = range[1] && range[2] ? Math.min(Number(range[2]), length - 1) : length - 1;
    if (start > end) {
      response.writeHead(416, { 'Content-Range': `bytes */${length}` }).end();
      return;
    }
    response.writeHead(206, { ...headers, 'Content-Range': `bytes ${start}-${end}/${length}`, 'Content-Length': end - start + 1 });
    response.end(request.method === 'HEAD' ? undefined : bytes.subarray(start, end + 1));
    return;
  }
  response.writeHead(200, { ...headers, 'Content-Length': length });
  response.end(request.method === 'HEAD' ? undefined : bytes);
}

export function liveRoom() {
  let room;
  let revision = 0;
  const bootId = randomUUID();
  const streams = new Set();
  const connections = new Map();

  function reset() {
    room = { id: randomUUID(), position: 0, revealed: false, questions: [], answers: new Map(), media: new Map() };
  }
  reset();

  function snapshot(player, hostRequest) {
    const { id, position, questions, answers, revealed } = room;
    const entry = questions[position - 1];
    const submissions = answers.get(player);
    const result = {
      bootId, id, revision, position, revealed, total: questions.length,
      question: revealed ? entry?.full : entry?.visible,
    };
    if (hostRequest) {
      result.links = playerLinks(hostRequest);
      result.connected = connections.size;
      result.answered = [...answers.values()].filter((responses) => responses.has(position)).length;
      if (entry) result.solution = correctAnswer(entry.full);
    }
    const submission = submissions?.get(position);
    if (submission) {
      const { outcome, ...answer } = submission;
      result.submission = revealed ? submission : answer;
    }
    if (player && position > questions.length) {
      result.review = questions.map(({ full }, index) => ({
        prompt: full.prompt,
        scored: getAnswerMode(full) !== 'caption',
        correct: correctAnswer(full),
        submission: submissions?.get(index + 1),
      }));
    }
    return result;
  }

  function publish() {
    revision++;
    for (const stream of streams) stream();
  }

  function subscribe(response, player, hostRequest) {
    response.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store, no-transform',
      'Connection': 'keep-alive',
    });
    const stream = () => response.write(`data: ${JSON.stringify(snapshot(player, hostRequest))}\n\n`);
    const heartbeat = setInterval(() => response.write(': keep-alive\n\n'), 15000);
    response.once('close', () => {
      clearInterval(heartbeat);
      streams.delete(stream);
      if (!player) return;
      const remaining = connections.get(player) - 1;
      if (remaining > 0) connections.set(player, remaining);
      else {
        connections.delete(player);
        publish();
      }
    });
    streams.add(stream);
    const previous = player ? connections.get(player) ?? 0 : 0;
    if (player) connections.set(player, previous + 1);
    if (player && previous === 0) publish();
    else stream();
  }

  return async (request, response, next) => {
    const url = new URL(request.url, 'http://localhost');
    const path = url.pathname;
    if (!path.startsWith('/api/live/')) return next();
    const action = path.slice('/api/live/'.length);
    const view = action === 'events' ? url.searchParams.get('view') : action;
    const host = view === 'host' || ['start', 'advance', 'reveal', 'reset'].includes(action);
    const read = request.method === 'GET';
    if (host && !isLocal(request)) return send(response, 403, { error: 'Панель ведущего доступна на компьютере с квизом.' });
    if (action.startsWith('media/') && (read || request.method === 'HEAD')) {
      return sendMedia(request, response, room.media.get(action.slice('media/'.length)));
    }

    let player;
    if (view === 'player' || action === 'answer') {
      player = /(?:^|;\s*)quiz-player=([a-f0-9-]{36})(?:;|$)/.exec(request.headers.cookie ?? '')?.[1];
      if (!player) {
        player = randomUUID();
        response.setHeader('Set-Cookie', `quiz-player=${player}; Path=/api/live; HttpOnly; SameSite=Strict; Max-Age=86400`);
      }
    }
    if (read && ['host', 'player', 'screen'].includes(view)) {
      const hostRequest = host ? request : undefined;
      if (action === 'events') return subscribe(response, player, hostRequest);
      return send(response, 200, snapshot(player, hostRequest));
    }
    if (request.method !== 'POST' || !['start', 'advance', 'reveal', 'reset', 'answer'].includes(action)) {
      return send(response, 404, { error: 'Команда не найдена.' });
    }
    if (request.headers.origin !== `http://${request.headers.host}`
      || !/^application\/json(?:;|$)/i.test(request.headers['content-type'] ?? '')) {
      return send(response, 403, { error: 'Открой квиз по его адресу и попробуй снова.' });
    }

    try {
      const body = await readJson(request, action === 'start' ? maximumBankBytes : 4096);
      if (body.id !== room.id || body.position !== room.position) {
        return send(response, 409, { error: 'Этап игры уже изменился.' });
      }
      if (action === 'start' && room.position === 0) {
        if (!Array.isArray(body.questions) || !body.questions.length) throw new Error('В квизе нет вопросов.');
        const media = new Map();
        const questions = body.questions.map((question) => prepareQuestion(question, media));
        room = { ...room, media, questions, position: 1 };
        publish();
      } else if (action === 'advance' && room.revealed) {
        room.position++;
        room.revealed = false;
        publish();
      } else if (action === 'reveal' && room.questions[room.position - 1] && !room.revealed) {
        room.revealed = true;
        publish();
      } else if (action === 'reset' && room.position > 0) {
        reset();
        publish();
      } else if (action === 'answer' && room.questions[room.position - 1]) {
        const submissions = room.answers.get(player) ?? new Map();
        if (!submissions.has(room.position)) {
          if (room.revealed) return send(response, 409, { error: 'Ведущий уже показал ответ.' });
          const submission = grade(room.questions[room.position - 1], body.answer);
          if (!submission) throw new Error('Проверь, что ответ заполнен.');
          submissions.set(room.position, submission);
          room.answers.set(player, submissions);
          publish();
        }
      } else {
        return send(response, 409, { error: 'Эта команда уже недоступна.' });
      }
      return send(response, 200, snapshot(player, host ? request : undefined));
    } catch (error) {
      return send(response, 400, { error: error instanceof SyntaxError ? 'Не удалось прочитать данные квиза.' : error.message });
    }
  };
}
