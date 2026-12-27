import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, RotateCcw, Trophy, X } from 'lucide-react';
import { useQuiz } from 'react-quiz-component';
import { QuestionCard } from './QuestionCard';
import { QuestionMedia } from './QuestionMedia';
import { answerOutcome, correctAnswer, getAnswerMode } from './answers';
import { getRounds } from './rounds';

export function Game({ questions: bank, onHome }) {
  const rounds = useMemo(() => getRounds(bank), [bank]);
  const questions = useMemo(() => rounds.flatMap((round, roundIndex) =>
    round.questions.map((question) => ({ ...question, section: round, roundIndex }))
  ), [rounds]);
  const quiz = useMemo(() => ({
    quizTitle: 'Дело о пропавшем контексте',
    questions: questions.map((question) => {
      const choice = getAnswerMode(question) === 'choice';
      return {
        question: question.prompt,
        questionType: 'text',
        answerSelectionType: 'single',
        answers: choice ? question.answers : ['Верно', 'Неверно'],
        correctAnswer: choice ? String(question.correct + 1) : '1',
        point: 1,
      };
    }),
  }), [questions]);
  const { state, actions } = useQuiz({ quiz, autoStart: true, showCorrectAnswer: true });
  const [picked, setPicked] = useState(null);
  const [written, setWritten] = useState('');
  const [photoOrder, setPhotoOrder] = useState([]);
  const [links, setLinks] = useState([]);
  const [captions, setCaptions] = useState({});
  const [openedRound, setOpenedRound] = useState(null);
  const heading = useRef(null);
  const nextButton = useRef(null);
  const revealHeading = useRef(null);
  const { currentQuestionIndex: index, status, feedback } = state;
  const checked = feedback !== null;
  const question = questions[index];
  const mode = getAnswerMode(question);
  const showIntro = status === 'active' && openedRound !== question?.roundIndex;
  const hiddenMedia = Boolean(question?.media?.revealAfterAnswer);
  const revealMedia = question?.revealMedia;
  const sequence = question?.photoSequence ?? question?.chatSequence;
  const pairs = question?.matchPairs;
  const hasReveal = hiddenMedia || Boolean(revealMedia || sequence || pairs);
  const scoredCount = questions.filter(({ captionPrompt }) => !captionPrompt).length;
  const score = status === 'completed' ? questions.filter((item, position) =>
    !item.captionPrompt && state.questionStates[position].outcome === 'correct'
  ).length : undefined;

  useEffect(() => {
    heading.current?.focus();
  }, [index, status, showIntro]);

  useEffect(() => {
    if (!checked) return;
    if (hasReveal) revealHeading.current?.focus();
    else nextButton.current?.focus({ preventScroll: true });
  }, [checked, hasReveal]);

  useEffect(() => {
    window.render_game_to_text = () => JSON.stringify({
      status: showIntro ? 'intro' : status,
      question: status === 'active' && !showIntro ? question?.prompt : undefined,
      questionNumber: status === 'active' && !showIntro ? index + 1 : undefined,
      round: status === 'active' ? question?.section.title : undefined,
      answers: status === 'active' && !question?.acceptedAnswers?.length ? question?.answers : undefined,
      selected: picked,
      written: question?.acceptedAnswers?.length ? written : undefined,
      photoOrder: sequence ? photoOrder : undefined,
      links: pairs ? links : undefined,
      feedback,
      score,
      scoredCount,
      total: questions.length,
    });
    return () => { delete window.render_game_to_text; };
  }, [status, showIntro, question, index, picked, written, sequence, photoOrder, pairs, links, feedback, score, scoredCount, questions.length]);

  if (status === 'completed') {
    const title = score === scoredCount
      ? 'Тебе можно доверить тост.'
      : score >= scoredCount / 2 ? 'Свой человек за столом.' : 'Тебя добавили после этой серии.';

    return (
      <section className="game-shell result-shell">
        <div className="result-card">
          <div className="result-icon"><Trophy size={30} aria-hidden="true" /></div>
          <p className="eyebrow">Дело закрыто</p>
          <h1 ref={heading} tabIndex={-1}>{scoredCount ? title : 'Подписи готовы.'}</h1>
          {scoredCount > 0 && (
            <>
              <p className="result-score">{score}<span> / {scoredCount}</span></p>
              <p className="muted">Правильные ответы</p>
            </>
          )}
          <div className="action-row result-actions">
            <button type="button" className="button primary" onClick={() => { setOpenedRound(null); setCaptions({}); actions.reset(); }}>
              <RotateCcw size={17} /> Сыграть ещё раз
            </button>
            <button type="button" className="button secondary" onClick={onHome}>На главную</button>
          </div>
        </div>
        <ol className="result-review" aria-label="Разбор ответов">
          {questions.map((question, questionIndex) => {
            if (question.captionPrompt) {
              return <li key={question.id}><div><strong>{question.prompt}</strong><p>{captions[question.id]}</p></div></li>;
            }
            const isCorrect = state.questionStates[questionIndex].outcome === 'correct';
            const ResultIcon = isCorrect ? Check : X;
            return (
              <li key={question.id}>
                <span className={isCorrect ? 'round-status success' : 'round-status missed'}>
                  <ResultIcon size={16} aria-label={isCorrect ? 'Верно' : 'Неверно'} />
                </span>
                <div><strong>{question.prompt}</strong><p>{correctAnswer(question)}</p></div>
              </li>
            );
          })}
        </ol>
      </section>
    );
  }

  if (status !== 'active' || !question) {
    return <p role="alert" className="game-shell">Квиз не запустился. Проверь вопросы в редакторе.</p>;
  }

  const { section, roundIndex } = question;
  const { Icon } = section;
  const outcome = answerOutcome(question, { picked, written, photoOrder, links });
  const ready = Boolean(outcome);
  const last = index === questions.length - 1;
  const endsRound = !last && questions[index + 1].roundIndex !== roundIndex;

  function checkAnswer(event) {
    event.preventDefault();
    if (checked || !ready) return;
    if (mode === 'caption') setCaptions((current) => ({ ...current, [question.id]: written.trim() }));
    actions.selectAnswer(mode === 'choice' ? picked : outcome === 'correct' ? 1 : 2);
  }

  function advance() {
    const result = last ? actions.submitQuiz() : actions.nextQuestion();
    if (result.ok) {
      setPicked(null);
      setWritten('');
      setPhotoOrder([]);
      setLinks([]);
    }
  }

  if (showIntro) {
    return (
      <section className="game-shell">
        <div className="game-top">
          <button type="button" className="text-button" onClick={onHome}><ArrowLeft size={17} /> На главную</button>
        </div>
        <section className="round-intro" aria-labelledby="round-intro-title">
          <p className="format-tag"><Icon size={16} aria-hidden="true" /> Раунд {roundIndex + 1} из {rounds.length}</p>
          <h1 ref={heading} id="round-intro-title" tabIndex={-1}>{section.title}</h1>
          <QuestionMedia media={section.introMedia} />
          <p className="round-intro-line">{section.introLine ?? section.description}</p>
          <button className="button primary" type="button" onClick={() => setOpenedRound(roundIndex)}>
            К вопросам <ArrowRight size={18} aria-hidden="true" />
          </button>
        </section>
      </section>
    );
  }

  return (
    <section className="game-shell">
      <div className="game-top">
        <button type="button" className="text-button" onClick={onHome}><ArrowLeft size={17} /> На главную</button>
        <span className="eyebrow">Вопрос {index + 1} из {questions.length}</span>
      </div>
      <div className="quiz-progress" role="progressbar" aria-label="Ход игры" aria-valuenow={index + 1} aria-valuemax={questions.length} aria-valuemin={0}>
        <span style={{ width: `${((index + 1) / questions.length) * 100}%` }} />
      </div>
      <QuestionCard
        question={question} roundCount={rounds.length} heading={heading} revealHeading={revealHeading}
        answers={state.answers} feedback={feedback} onSubmit={checkAnswer} ready={ready}
        picked={picked} setPicked={setPicked} written={written} setWritten={setWritten}
        photoOrder={photoOrder} setPhotoOrder={setPhotoOrder} links={links} setLinks={setLinks}
      >
        {checked && (
          <button type="button" ref={nextButton} className="button primary" disabled={!state.canGoNext && !state.canSubmit} onClick={advance}>
            {last ? 'Показать результат' : endsRound ? 'Следующий раунд' : 'Дальше'} <ArrowRight size={18} aria-hidden="true" />
          </button>
        )}
      </QuestionCard>
    </section>
  );
}
