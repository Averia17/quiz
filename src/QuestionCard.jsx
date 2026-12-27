import { ArrowRight, Check, LockKeyhole, X } from 'lucide-react';
import { MatchPairs, MatchReveal } from './MatchPairs';
import { PhotoOrder, PhotoTimeline } from './PhotoOrder';
import { mediaTitles, QuestionMedia } from './QuestionMedia';
import { correctAnswer, getAnswerMode } from './answers';

export const answerLetters = 'АБВГДЕЖЗ';

export function QuestionCard({
  question, roundCount, heading, revealHeading, answers, feedback, showSolution, disabled, onSubmit, ready,
  picked, setPicked, written, setWritten, photoOrder, setPhotoOrder, links, setLinks,
  submitLabel, feedbackHeading, lockedMediaHint = 'откроется после ответа', children,
}) {
  const { section, roundIndex } = question;
  const { Icon } = section;
  const mode = getAnswerMode(question);
  const open = mode === 'open' || mode === 'caption';
  const checked = Boolean(feedback || showSolution);
  const hiddenMedia = Boolean(question.media?.revealAfterAnswer);
  const revealMedia = question.revealMedia;
  const sequence = question.photoSequence ?? question.chatSequence;
  const pairs = question.matchPairs;
  const hasReveal = hiddenMedia || Boolean(revealMedia || sequence || pairs);

  return (
    <form className="question-card" onSubmit={onSubmit}>
      <p className="format-tag"><Icon size={16} aria-hidden="true" /> Раунд {roundIndex + 1} из {roundCount} · {section.title}</p>
      <h1 ref={heading} tabIndex={-1}>{question.prompt}</h1>
      {question.clue && (section.id === 'authors' ? (
        <figure className="chat-fragment">
          <figcaption><span className="redacted-author" aria-hidden="true" /> Автор скрыт</figcaption>
          <blockquote>{question.clue}</blockquote>
        </figure>
      ) : <blockquote>{question.clue}</blockquote>)}
      {hiddenMedia ? (
        !checked && <p className="locked-media">
          <LockKeyhole size={17} aria-hidden="true" />
          {mediaTitles[question.media.kind]} {lockedMediaHint}
        </p>
      ) : <QuestionMedia media={question.media} />}
      <fieldset className="question-inputs" disabled={disabled || checked}>
        {sequence ? (
          !checked && <PhotoOrder frames={sequence} order={photoOrder} onChange={setPhotoOrder} />
        ) : pairs ? (
          !checked && <MatchPairs key={question.id} pairs={pairs} options={question.matchOptions} links={links} onChange={setLinks} />
        ) : open ? (
          <label className="field open-answer">{mode === 'caption' ? 'Подпись вашей команды' : 'Твой ответ'}
            <input value={written} onChange={(event) => setWritten(event.target.value)} maxLength={180} placeholder={mode === 'caption' ? 'Дайте кадру название' : 'Впиши ответ'} autoComplete="off" />
          </label>
        ) : <fieldset className={`answers${question.pictureAnswers ? ' picture-answers' : ''}`}>
          <legend className="visually-hidden">Варианты ответа</legend>
          {answers.map((answer) => {
            const selected = picked === answer.answerNumber;
            let marker = answerLetters[answer.answerNumber - 1];
            if (answer.feedback === 'correct') marker = <Check size={18} aria-label="Правильный вариант" />;
            if (answer.feedback === 'incorrect') marker = <X size={18} aria-label="Неверный вариант" />;
            return (
              <label className="answer" data-feedback={answer.feedback ?? undefined} key={answer.answerNumber}>
                <input type="radio" name="answer" checked={selected} onChange={() => setPicked(answer.answerNumber)} />
                <span className="answer-marker">{marker}</span>
                {question.pictureAnswers ? (
                  <img src={question.pictureAnswers[answer.answerNumber - 1].source} alt={question.pictureAnswers[answer.answerNumber - 1].description} />
                ) : <span>{answer.value}</span>}
              </label>
            );
          })}
        </fieldset>}
      </fieldset>
      <div aria-live="polite">
        {checked && !(showSolution && mode === 'caption') && (
          <div className={`feedback ${showSolution || feedback === 'correct' ? 'success' : 'missed'}`}>
            <strong>{feedbackHeading ?? (showSolution ? 'Разбор вопроса' : mode === 'caption' ? 'Прочитайте подпись вслух' : feedback === 'correct' ? 'В точку!' : sequence ? 'Порядок сбился' : 'Вот как было')}</strong>
            {!sequence && !pairs && mode !== 'caption' && <p>Правильный ответ — <b>{correctAnswer(question)}</b></p>}
            {!sequence && !pairs && question.explanation && <p>{question.explanation}</p>}
          </div>
        )}
      </div>
      {hasReveal && checked && (
        <section className="media-reveal" aria-labelledby="media-reveal-title">
          <h2 id="media-reveal-title" ref={revealHeading} tabIndex={-1}>
            {sequence ? 'Как всё было' : pairs ? 'Что с чем совпало' : hiddenMedia && revealMedia ? 'Из архива чата' : `${mediaTitles[(revealMedia ?? question.media).kind]} из чата`}
          </h2>
          {(sequence || pairs) && (
            <>
              {sequence ? <PhotoTimeline frames={sequence} /> : <MatchReveal pairs={pairs} />}
              {question.explanation && <p className="photo-order-ending">{question.explanation}</p>}
            </>
          )}
          {hiddenMedia && <QuestionMedia media={question.media} />}
          <QuestionMedia media={revealMedia} />
        </section>
      )}
      {(children || (!checked && onSubmit)) && (
        <div className="question-actions">
          {children || (
            <button type="submit" className="button primary" disabled={!ready || disabled}>
              {submitLabel ?? (mode === 'caption' ? 'Открыть архивную подпись' : 'Проверить ответ')} <ArrowRight size={18} aria-hidden="true" />
            </button>
          )}
        </div>
      )}
    </form>
  );
}
