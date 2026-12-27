import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowRight, Play } from 'lucide-react';
import '@fontsource-variable/golos-text';
import '@fontsource-variable/unbounded';
import { Game } from './Game';
import { QuizCover } from './QuizCover';
import { starterQuestions } from './questions';
import { getRoundId, getRounds } from './rounds';
import { loadQuestions } from './storage';
import './styles.css';

const questionCount = new Intl.PluralRules('ru');
const questionWords = { one: 'вопрос', few: 'вопроса', many: 'вопросов', other: 'вопроса' };

function Home({ questions, loading, onStart }) {
  const activeRounds = getRounds(questions);
  return (
    <>
      <QuizCover>
        <button type="button" className="button primary hero-button" disabled={loading} onClick={() => onStart()}>
          <Play size={18} fill="currentColor" aria-hidden="true" /> Начать квиз <ArrowRight size={19} aria-hidden="true" />
        </button>
      </QuizCover>
      <section className="rounds" aria-labelledby="rounds-title">
        <div className="section-heading">
          <h2 id="rounds-title">Раунды</h2>
          <span>{questions.length} {questionWords[questionCount.select(questions.length)]}</span>
        </div>
        <ul className="format-cards">
          {activeRounds.map(({ id, Icon, title, description, questions: items }) => (
            <li className={`format-card ${id}-card`} key={id}>
              <button type="button" className="round-button" aria-label={`Сыграть раунд «${title}»`} disabled={loading} onClick={() => onStart(id)}>
                <span className="format-icon"><Icon size={23} strokeWidth={1.8} aria-hidden="true" /></span>
                <span><strong>{title}</strong><small>{description}</small></span>
                <span className="format-count" aria-label={`Вопросов в раунде: ${items.length}`}>{items.length}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

function App() {
  const [questions, setQuestions] = useState(starterQuestions);
  const [screen, setScreen] = useState('home');
  const [gameRound, setGameRound] = useState(null);
  const [loading, setLoading] = useState(true);
  const [storageFailed, setStorageFailed] = useState(false);
  const main = useRef(null);
  const moved = useRef(false);

  useEffect(() => {
    let active = true;
    loadQuestions()
      .then((loaded) => { if (active) setQuestions(loaded); })
      .catch(() => { if (active) setStorageFailed(true); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (moved.current) {
      window.scrollTo(0, 0);
      main.current.querySelector('h1')?.focus({ preventScroll: true });
    }
    moved.current = true;
  }, [screen]);

  function showHome() { setScreen('home'); }

  function startGame(roundId = null) {
    setGameRound(roundId);
    setScreen('game');
  }

  return (
    <div className="app-shell">
      <header className="app-header">
        <button type="button" className="brand" onClick={showHome} aria-label="Мухоморы — главная">
          <span className="brand-mark" aria-hidden="true">🍄</span>
          <span>Мухоморы</span>
        </button>
      </header>
      <main ref={main}>
        {storageFailed && <p className="storage-notice" role="status">Хранилище браузера не открылось. Загружены стартовые вопросы.</p>}
        {screen === 'home' && <Home questions={questions} loading={loading} onStart={startGame} />}
        {screen === 'game' && <Game questions={gameRound ? questions.filter((question) => getRoundId(question) === gameRound) : questions} onHome={showHome} />}
      </main>
      <footer className="app-footer"><span>Квиз для своих</span><span>Мухоморы 🍄</span></footer>
    </div>
  );
}

createRoot(document.getElementById('root')).render(<App />);
