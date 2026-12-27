import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowRight, Check, Clock, Pencil, Trophy, X } from 'lucide-react';
import '@fontsource-variable/golos-text';
import '@fontsource-variable/unbounded';
import { getAnswerMode, normalizeAnswer } from './answers';
import { rounds } from './rounds';
import { QuestionCard } from './QuestionCard';
import { QuizCover } from './QuizCover';
import { liveRequest, useRoom } from './live-connection';
import './styles.css';

const LiveHost = lazy(() => import('./LiveHost'));
const view = window.location.pathname === '/admin' ? 'host' : window.location.pathname === '/screen' ? 'screen' : 'player';
const editing = view === 'host' && new URLSearchParams(window.location.search).get('view') === 'editor';
const sharedScreen = view === 'screen';
const roundIcons = new Map(rounds.map(({ id, Icon }) => [id, Icon]));

function Waiting() {
  return (
    <QuizCover>
      <p className="live-wait" role="status"><Clock size={17} aria-hidden="true" /> Ждём, когда ведущий откроет первый вопрос</p>
    </QuizCover>
  );
}

function LiveQuestion({ room, opened, onOpen, onSubmit, connectionLost }) {
  const heading = useRef(null);
  const revealHeading = useRef(null);
  const [picked, setPicked] = useState(null);
  const [written, setWritten] = useState('');
  const [photoOrder, setPhotoOrder] = useState([]);
  const [links, setLinks] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submission = room.submission;
  const submitted = Boolean(submission);
  const outcome = submission?.outcome;
  const revealed = room.revealed;
  const showSolution = revealed && !outcome;
  const raw = room.question;
  const question = { ...raw, section: { ...raw.section, Icon: roundIcons.get(raw.section.id) } };
  const mode = getAnswerMode(question);
  const feedbackHeading = outcome && mode !== 'caption' ? (outcome === 'correct' ? 'Ответ верный' : 'Ответ неверный') : undefined;
  const answer = { picked, written, photoOrder, links };
  const ready = mode === 'choice' ? picked !== null
    : mode === 'match' ? question.matchPairs.every((_, slot) => Number.isInteger(links[slot]))
    : mode === 'sequence' ? photoOrder.length === (question.photoSequence ?? question.chatSequence).length
    : Boolean(normalizeAnswer(written));
  const answers = question.answers?.map((value, index) => {
    const answerNumber = index + 1;
    let feedback;
    if (revealed) {
      if (index === question.correct) feedback = 'correct';
      else if (answerNumber === submission?.picked) feedback = 'incorrect';
    }
    return { value, answerNumber, feedback };
  });
  useEffect(() => { heading.current?.focus(); }, []);
  useEffect(() => {
    const reveal = revealHeading.current;
    if (!revealed || !reveal) return;
    reveal.focus({ preventScroll: sharedScreen });
    if (sharedScreen) reveal.closest('.media-reveal')?.scrollIntoView({ block: 'center' });
  }, [revealed]);

  async function submit(event) {
    event.preventDefault();
    if (!ready || busy || submitted || revealed || connectionLost || sharedScreen) return;
    setBusy(true);
    setError('');
    try {
      await onSubmit(room, answer);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  let actions = null;
  if (outcome) {
    actions = (
      <>
        <p className="muted" role="status">{opened ? 'Ведущий открыл следующий этап' : 'Ждём ведущего'}</p>
        <button type="button" className="button primary" disabled={!opened || connectionLost} onClick={onOpen}>
          {room.position === room.total || opened === 'finished' ? 'Показать итог' : 'Следующий вопрос'} <ArrowRight size={18} aria-hidden="true" />
        </button>
      </>
    );
  } else if (submitted) {
    actions = <p className="muted" role="status">Ответ принят. Ждём, когда ведущий покажет ответ.</p>;
  } else if (!sharedScreen && revealed) {
    actions = <p className="muted" role="status">Приём ответов закрыт.</p>;
  }

  return (
    <section className="game-shell">
      <div className="game-top live-question-top"><span className="eyebrow">Вопрос {room.position} из {room.total}</span></div>
      <div className="quiz-progress" role="progressbar" aria-label="Ход игры" aria-valuenow={room.position} aria-valuemax={room.total} aria-valuemin={0}>
        <span style={{ width: `${100 * room.position / room.total}%` }} />
      </div>
      <QuestionCard
        question={question} roundCount={question.roundCount} heading={heading} revealHeading={revealHeading}
        answers={answers} feedback={outcome} feedbackHeading={feedbackHeading} showSolution={showSolution}
        onSubmit={sharedScreen || submitted || revealed ? undefined : submit}
        disabled={sharedScreen || submitted || revealed || busy || connectionLost} ready={ready}
        submitLabel="Ответить" lockedMediaHint="откроется, когда ведущий покажет ответ"
        picked={submitted ? submission.picked ?? null : picked} setPicked={setPicked}
        written={submitted ? submission.written ?? '' : written} setWritten={setWritten}
        photoOrder={submission?.photoOrder ?? photoOrder} setPhotoOrder={setPhotoOrder}
        links={submission?.links ?? links} setLinks={setLinks}
      >
        {actions}
      </QuestionCard>
      {error && !submitted && !revealed && <p className="storage-notice" role="alert">{error}</p>}
    </section>
  );
}

function LiveResult({ review }) {
  const scored = review?.filter(({ scored }) => scored) ?? [];
  const score = scored.filter(({ submission }) => submission?.outcome === 'correct').length;
  return (
    <section className="game-shell result-shell">
      <div className="result-card">
        <div className="result-icon"><Trophy size={30} aria-hidden="true" /></div>
        <h1>{sharedScreen ? 'Квиз завершён' : 'Твой итог'}</h1>
        {!sharedScreen && (
          <>
            {scored.length > 0 && <p className="result-score">{score}<span> / {scored.length}</span></p>}
            <p className="muted">{scored.length ? 'Правильные ответы' : 'Подписи команды'}</p>
          </>
        )}
      </div>
      {review && (
        <ol className="result-review" aria-label="Разбор ответов">
          {review.map(({ prompt, correct, scored, submission }, index) => {
            const isCorrect = submission?.outcome === 'correct';
            const ResultIcon = isCorrect ? Check : X;
            return (
              <li key={index}>
                {scored && submission && (
                  <span className={isCorrect ? 'round-status success' : 'round-status missed'}>
                    <ResultIcon size={16} aria-label={isCorrect ? 'Верно' : 'Неверно'} />
                  </span>
                )}
                <div>
                  <strong>{prompt}</strong>
                  {scored && <p>{correct}</p>}
                  {!submission && <p className="muted">Без ответа</p>}
                  {!scored && submission && <p>{submission.written}</p>}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

function LiveGame({ room, lastReview, update, connectionLost }) {
  const [dismissedReview, setDismissedReview] = useState(0);
  const { position } = room;
  if (!position) return <Waiting />;
  const held = lastReview && lastReview.position < position && lastReview.position > dismissedReview;
  const finished = position > room.total;
  if (finished && !held) return <LiveResult review={room.review} />;

  async function answer(current, input) {
    update(await liveRequest('answer', { id: current.id, position: current.position, answer: input }));
  }

  const shown = held ? lastReview : room;
  return (
    <LiveQuestion key={`${shown.id}:${shown.position}`} room={shown} connectionLost={connectionLost}
      opened={held && (finished ? 'finished' : 'question')} onOpen={() => setDismissedReview(shown.position)} onSubmit={answer} />
  );
}

function LiveApp() {
  const connection = useRoom(editing ? null : view);
  const { room, connectionLost } = connection;
  return (
    <div className={`app-shell live-app${sharedScreen ? ' tv-screen' : ''}`}>
      <header className="app-header">
        <span className="brand"><span className="brand-mark" aria-hidden="true">🍄</span> Мухоморы</span>
        {view === 'host' && !editing && (
          <a className="button secondary" href="/admin?view=editor"><Pencil size={16} aria-hidden="true" /> Редактор</a>
        )}
      </header>
      <main>
        {connectionLost && !editing && <p className="storage-notice" role="status">Связь с квизом пропала. Подключаемся снова…</p>}
        {view === 'host' && (room || editing) ? (
          <Suspense fallback={<p role="status">Загружаем панель ведущего…</p>}>
            <LiveHost {...connection} editing={editing} />
          </Suspense>
        ) : room ? <LiveGame key={room.id} {...connection} /> : <p role="status">Подключаемся к квизу…</p>}
      </main>
    </div>
  );
}

createRoot(document.getElementById('root')).render(<LiveApp />);
