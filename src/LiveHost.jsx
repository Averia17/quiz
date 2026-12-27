import { useEffect, useState } from 'react';
import { ArrowRight, Monitor, Users } from 'lucide-react';
import { Editor } from './Editor';
import { getRounds } from './rounds';
import { loadQuestions } from './storage';
import { liveRequest } from './live-connection';

const fileTypes = {
  avif: 'image/avif', gif: 'image/gif', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp',
  mp4: 'video/mp4', webm: 'video/webm', mp3: 'audio/mpeg', ogg: 'audio/ogg', oga: 'audio/ogg',
  opus: 'audio/ogg', m4a: 'audio/mp4', wav: 'audio/wav',
};

async function prepareAttachment(media) {
  if (!media?.file) return media;
  const { file, ...metadata } = media;
  const encoded = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.slice(reader.result.indexOf(',') + 1));
    reader.onerror = () => reject(new Error('Не удалось прочитать один из файлов редактора.'));
    reader.readAsDataURL(file);
  });
  const extension = file.name.split('.').at(-1).toLowerCase();
  return { ...metadata, upload: { type: fileTypes[extension] ?? file.type, base64: encoded } };
}

async function prepareQuestions(rounds) {
  const prepared = [];
  for (const [roundIndex, { id, title, questions }] of rounds.entries()) {
    for (const question of questions) {
      prepared.push({
        ...question, section: { id, title }, roundIndex, roundCount: rounds.length,
        media: await prepareAttachment(question.media),
        revealMedia: await prepareAttachment(question.revealMedia),
      });
    }
  }
  return prepared;
}

export default function LiveHost({ room, update, connectionLost, editing }) {
  const [bank, setBank] = useState(null);
  const [round, setRound] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    loadQuestions().then(setBank).catch(() => setError('Не удалось загрузить вопросы из редактора.'));
  }, []);

  if (editing) {
    return bank ? (
      <Editor questions={bank} onQuestions={setBank} onBack={() => window.location.assign('/admin')} busy={busy} onBusy={setBusy} />
    ) : (
      <section className="editor-shell">
        <a className="text-button" href="/admin">К управлению игрой</a>
        {error ? <p className="storage-notice" role="alert">{error}</p> : <p role="status">Загружаем вопросы…</p>}
      </section>
    );
  }

  const rounds = getRounds(bank ?? []);
  const lobby = room.position === 0;
  const finished = room.position > room.total;

  async function change(action) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const payload = { id: room.id, position: room.position };
      if (action === 'start') {
        const freshRounds = getRounds(await loadQuestions());
        payload.questions = await prepareQuestions(round ? freshRounds.filter(({ id }) => id === round) : freshRounds);
      }
      update(await liveRequest(action, payload));
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="game-shell host-shell">
      <div className="question-card host-card">
        <p className="format-tag">Ведущий</p>
        <h1>{lobby ? 'Главная · этап 0' : finished ? 'Квиз завершён' : `Вопрос ${room.position} из ${room.total}`}</h1>
        {lobby ? (
          <label className="field host-round">Какие вопросы открыть
            <select value={round} onChange={(event) => setRound(event.target.value)} disabled={busy || !bank}>
              <option value="">Весь квиз</option>
              {rounds.map(({ id, title }) => <option value={id} key={id}>{title}</option>)}
            </select>
          </label>
        ) : room.question && (
          <div className="host-details">
            <h2>{room.question.prompt}</h2>
            <p>Ответ для ведущего — <strong>{room.solution}</strong></p>
            <p role="status" className="host-count"><Users size={17} aria-hidden="true" /> Ответили — {room.answered}</p>
          </div>
        )}
        {!finished && <p className="muted">Игроков на связи — {room.connected}</p>}
        {error && <p className="storage-notice" role="alert">{error}</p>}
        <div className="action-row host-actions">
          {(lobby || room.revealed) && (
            <button type="button" className="button primary" disabled={busy || connectionLost || (lobby && !rounds.length)} onClick={() => change(lobby ? 'start' : 'advance')}>
              {lobby ? (busy ? 'Открываем…' : 'Открыть первый вопрос') : room.position === room.total ? 'Завершить квиз' : 'Следующий вопрос'}
              <ArrowRight size={18} aria-hidden="true" />
            </button>
          )}
          {room.question && !room.revealed && (
            <button type="button" className="button primary" disabled={busy || connectionLost} onClick={() => change('reveal')}>
              Показать ответ
            </button>
          )}
          {!lobby && (
            <button type="button" className="button secondary" disabled={busy || connectionLost} onClick={() => {
              if (window.confirm('Вернуть всех на главную и очистить ответы этой игры?')) change('reset');
            }}>
              {finished ? 'Новая игра' : 'Вернуть на главную'}
            </button>
          )}
        </div>
      </div>
      <div className="question-card host-card host-connections">
        <h2>Подключение</h2>
        <a className="button secondary" href="/screen" target="_blank" rel="noopener"><Monitor size={18} aria-hidden="true" /> Открыть экран для ТВ</a>
        <p>Участники открывают на телефонах один из адресов вашей сети.</p>
        {room.links.length ? (
          <ul className="host-links">{room.links.map((link) => <li key={link}><a href={link}>{link}</a></li>)}</ul>
        ) : <p className="muted">Подключи компьютер к общей сети. Адрес появится здесь.</p>}
      </div>
    </section>
  );
}
