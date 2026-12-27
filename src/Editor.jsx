import { useState } from 'react';
import { ArrowLeft, Check, ChevronRight, CirclePlay, Film, Image, MessageSquareQuote, Mic, Plus, Save, Trash2, Upload, X } from 'lucide-react';
import { answerLetters } from './QuestionCard';
import { QuestionMedia } from './QuestionMedia';
import { questionFormats } from './questions';
import { getAnswerMode, normalizeAnswer } from './answers';
import { getRoundId, getRounds, rounds } from './rounds';
import { deleteQuestion, saveQuestion } from './storage';

const icons = { text: MessageSquareQuote, image: Image, video: Film, audio: Mic, circle: CirclePlay };
const videoTypes = { accept: '.mp4,.webm', pattern: /\.(mp4|webm)$/i, hint: 'MP4 или WebM' };
const fileTypes = {
  image: { accept: '.avif,.gif,.jpg,.jpeg,.png,.webp', pattern: /\.(avif|gif|jpe?g|png|webp)$/i, hint: 'JPG, PNG, GIF, WebP или AVIF' },
  video: videoTypes,
  circle: videoTypes,
  audio: { accept: '.mp3,.ogg,.oga,.opus,.m4a,.wav', pattern: /\.(mp3|ogg|oga|opus|m4a|wav)$/i, hint: 'MP3, OGG, OPUS, M4A или WAV' },
};

function newDraft() {
  return { id: crypto.randomUUID(), prompt: '', clue: '', answers: ['', '', '', ''], correct: -1, explanation: '' };
}

function AttachmentFields({ kind, media, onChange, onError, answerOnly = false }) {
  const { accept, pattern, hint } = fileTypes[kind];

  function attach(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.size || !pattern.test(file.name)) {
      onError(`Выбери файл в формате ${hint}.`);
      return;
    }
    onChange({
      kind,
      file,
      description: media?.description ?? '',
      transcript: media?.transcript,
      revealAfterAnswer: media?.revealAfterAnswer,
    });
  }

  return (
    <div className="attachment">
      <label className="upload-field">
        <Upload size={19} aria-hidden="true" />
        <span><strong>{media ? 'Заменить файл' : 'Прикрепить файл'}</strong><small>{hint}</small></span>
        <input type="file" accept={accept} onChange={attach} />
      </label>
      {media && (
        <>
          <div className="attachment-title">
            <span>{media.file?.name ?? 'Медиа этого вопроса'}</span>
            <button type="button" className="text-button" onClick={() => onChange(undefined)}>Убрать файл</button>
          </div>
          {!answerOnly && (
            <label className="reveal-option">
              <input type="checkbox" checked={Boolean(media.revealAfterAnswer)} onChange={(event) => onChange({ ...media, revealAfterAnswer: event.target.checked })} />
              Показывать файл после ответа
            </label>
          )}
          <QuestionMedia media={media} />
          <label className="field">Описание файла
            <input value={media.description} maxLength={200} onChange={(event) => onChange({ ...media, description: event.target.value })} />
          </label>
          {kind !== 'image' && (
            <label className="field">Расшифровка <span className="optional">необязательно</span>
              <textarea value={media.transcript ?? ''} rows={2} maxLength={1000} onChange={(event) => onChange({ ...media, transcript: event.target.value })} />
            </label>
          )}
        </>
      )}
    </div>
  );
}

function tidyMedia(media) {
  if (!media) return undefined;
  return {
    ...media,
    description: media.description?.trim() || `${questionFormats[media.kind]} к вопросу`,
    transcript: media.transcript?.trim(),
  };
}

function QuestionForm({ question, canDelete, onSaved, onDeleted, onBusy }) {
  const [draft, setDraft] = useState(() => question ?? newDraft());
  const [round, setRound] = useState(question ? getRoundId(question) : rounds[0].id);
  const [open, setOpen] = useState(Boolean(question?.acceptedAnswers?.length));
  const [acceptedText, setAcceptedText] = useState(question?.acceptedAnswers?.join('\n') ?? '');
  const [kind, setKind] = useState(question?.media?.kind ?? 'text');
  const [revealKind, setRevealKind] = useState(question?.revealMedia?.kind ?? '');
  const [pending, setPending] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const sequence = draft.photoSequence ?? draft.chatSequence;
  const answerMode = getAnswerMode(draft);
  const fixedMode = ['sequence', 'match', 'caption'].includes(answerMode);

  function change(values) {
    setDraft((current) => ({ ...current, ...values }));
    setSaved(false);
    setError('');
  }

  function chooseKind(value) {
    if (kind === value) return;
    setKind(value);
    change({ media: undefined });
  }

  function editFrame(index, values) {
    const field = draft.photoSequence ? 'photoSequence' : 'chatSequence';
    change({ [field]: sequence.map((frame, position) => position === index ? { ...frame, ...values } : frame) });
  }

  function removeAnswer(index) {
    const answers = draft.answers.filter((_, position) => position !== index);
    let correct = draft.correct;
    if (correct === index) correct = -1;
    if (correct > index) correct -= 1;
    change({ answers, correct });
  }

  async function save(event) {
    event.preventDefault();
    if (pending) return;
    const prompt = draft.prompt.trim();
    const answers = draft.answers?.map((answer) => answer.trim()) ?? [];
    const acceptedAnswers = acceptedText.split('\n').map((answer) => answer.trim()).filter((answer) => normalizeAnswer(answer));
    if (!prompt || (!fixedMode && !open && answers.some((answer) => !answer))) {
      setError(open ? 'Заполни вопрос.' : 'Заполни вопрос и все варианты ответа.');
      return;
    }
    if (open && !acceptedAnswers.length) {
      setError('Впиши хотя бы один правильный ответ.');
      return;
    }
    if (!fixedMode && !open && !answers[draft.correct]) {
      setError('Отметь правильный вариант круглой кнопкой слева от ответа.');
      return;
    }
    if ((kind !== 'text' && !draft.media) || (revealKind && !draft.revealMedia)) {
      setError('Прикрепи файл для этого вопроса.');
      return;
    }

    const next = {
      ...draft, prompt, round, answers, correct: draft.correct ?? -1,
      acceptedAnswers: open ? acceptedAnswers : undefined,
      clue: draft.clue?.trim(), explanation: draft.explanation?.trim(),
      media: tidyMedia(draft.media), revealMedia: tidyMedia(draft.revealMedia),
    };

    setPending(true);
    onBusy(true);
    setError('');
    try {
      const questions = await saveQuestion(next);
      setDraft(next);
      setSaved(true);
      onSaved(questions, next.id);
    } catch (failure) {
      setError(failure.name === 'QuotaExceededError'
        ? 'Хранилище браузера заполнено. Попробуй прикрепить файл поменьше.'
        : 'Не удалось сохранить вопрос в браузере. Попробуй ещё раз.');
    } finally {
      setPending(false);
      onBusy(false);
    }
  }

  async function remove() {
    if (pending) return;
    setPending(true);
    onBusy(true);
    try {
      onDeleted(await deleteQuestion(question.id));
    } catch (failure) {
      setConfirmDelete(false);
      setError(failure instanceof DOMException ? 'Не удалось удалить вопрос. Попробуй ещё раз.' : failure.message);
    } finally {
      setPending(false);
      onBusy(false);
    }
  }

  return (
    <form className="edit-form" onSubmit={save}>
      <h2>{question ? 'Редактировать вопрос' : 'Новый вопрос'}</h2>
      <fieldset className="form-fields" disabled={pending}>
        <legend className="visually-hidden">Содержание вопроса</legend>
        <label className="field">Вопрос
          <textarea value={draft.prompt} rows={2} maxLength={280} onChange={(event) => change({ prompt: event.target.value })} required />
        </label>
        <div className="editor-selects">
          <label className="field">Раунд
            <select value={round} onChange={(event) => { setRound(event.target.value); setSaved(false); }}>
              {rounds.map(({ id, title }) => <option value={id} key={id}>{title}</option>)}
            </select>
          </label>
          <label className="field">Как отвечать
            <select value={fixedMode ? answerMode : open ? 'open' : 'choice'} disabled={fixedMode || Boolean(draft.pictureAnswers)} onChange={(event) => {
              const isOpen = event.target.value === 'open';
              setOpen(isOpen);
              if (!isOpen && !draft.answers?.length) change({ answers: ['', '', '', ''], correct: -1 });
              setSaved(false);
              setError('');
            }}>
              <option value="choice">Выбрать вариант</option>
              <option value="open">Вписать ответ</option>
              <option value="sequence" disabled>Собрать порядок</option>
              <option value="match" disabled>Сопоставить пары</option>
              <option value="caption" disabled>Придумать подпись</option>
            </select>
          </label>
        </div>
        {sequence && (
          <fieldset className="answer-editor">
            <legend>Карточки в правильном порядке</legend>
            {sequence.map((frame, index) => (
              <div className="edit-sequence-frame" key={frame.source ?? index}>
                {frame.source ? <img src={frame.source} alt={frame.description} /> : <p>{frame.text}</p>}
                <div>
                  <label className="field">{index + 1}. Название кадра
                    <input value={frame.title} maxLength={70} required onChange={(event) => editFrame(index, { title: event.target.value })} />
                  </label>
                  <label className="field">Подпись после ответа
                    <textarea value={frame.caption} rows={2} maxLength={250} onChange={(event) => editFrame(index, { caption: event.target.value })} />
                  </label>
                </div>
              </div>
            ))}
          </fieldset>
        )}
        {draft.matchPairs && (
          <fieldset className="answer-editor">
            <legend>Правильные пары</legend>
            {draft.matchPairs.map(({ clue, answer, photo }) => (
              <div className="edit-sequence-frame" key={clue}>
                {photo ? <img src={photo.source} alt={photo.description} /> : <span>{clue}</span>}
                <strong>{answer}</strong>
              </div>
            ))}
          </fieldset>
        )}
        <div className="format-picker" role="group" aria-label="Вложение">
          {Object.entries(questionFormats).map(([value, name]) => {
            const Icon = icons[value];
            return (
              <button type="button" className="button secondary" aria-pressed={kind === value} onClick={() => chooseKind(value)} key={value}>
                <Icon size={16} aria-hidden="true" /> {name}
              </button>
            );
          })}
        </div>
        {kind !== 'text' && (
          <AttachmentFields kind={kind} media={draft.media} onChange={(media) => change({ media })} onError={setError} />
        )}
        <label className="field">Цитата или подсказка <span className="optional">необязательно</span>
          <textarea value={draft.clue ?? ''} rows={2} maxLength={600} onChange={(event) => change({ clue: event.target.value })} />
        </label>
        {fixedMode ? null : open ? (
          <label className="field">Правильные ответы <span className="optional">по одному на строку</span>
            <textarea value={acceptedText} rows={4} maxLength={1500} required onChange={(event) => {
              setAcceptedText(event.target.value);
              setSaved(false);
              setError('');
            }} />
          </label>
        ) : <fieldset className="answer-editor">
          <legend>Варианты ответа</legend>
          <p>Отметь правильный вариант слева.</p>
          {draft.answers.map((answer, index) => (
            <div className="edit-answer" key={index}>
              <input type="radio" name="correct-answer" aria-label={`Вариант ${answerLetters[index]} правильный`} checked={draft.correct === index} onChange={() => change({ correct: index })} />
              <input type="text" aria-label={`Вариант ${answerLetters[index]}`} placeholder={`Вариант ${answerLetters[index]}`} maxLength={180} value={answer} required onChange={(event) => change({ answers: draft.answers.map((value, position) => position === index ? event.target.value : value) })} />
              {!draft.pictureAnswers && <button type="button" className="icon-button" aria-label={`Удалить вариант ${answerLetters[index]}`} disabled={draft.answers.length <= 2} onClick={() => removeAnswer(index)}><X size={17} /></button>}
            </div>
          ))}
          {!draft.pictureAnswers && (
            <button type="button" className="text-button" disabled={draft.answers.length >= answerLetters.length} onClick={() => change({ answers: [...draft.answers, ''] })}>
              <Plus size={16} /> Добавить вариант
            </button>
          )}
        </fieldset>}
        <label className="field">Что было на самом деле <span className="optional">после ответа</span>
          <textarea value={draft.explanation ?? ''} rows={2} maxLength={600} onChange={(event) => change({ explanation: event.target.value })} />
        </label>
        <label className="field">Дополнительное вложение после ответа
          <select value={revealKind} onChange={(event) => { setRevealKind(event.target.value); change({ revealMedia: undefined }); }}>
            <option value="">Без вложения</option>
            {Object.keys(fileTypes).map((value) => <option value={value} key={value}>{questionFormats[value]}</option>)}
          </select>
        </label>
        {revealKind && (
          <AttachmentFields kind={revealKind} media={draft.revealMedia} onChange={(revealMedia) => {
            if (!revealMedia) setRevealKind('');
            change({ revealMedia });
          }} onError={setError} answerOnly />
        )}
        {error && <p className="feedback missed" role="alert">{error}</p>}
        {saved && <p className="feedback success save-status" role="status"><Check size={18} /> Вопрос сохранён</p>}
        <div className="action-row editor-actions">
          <button type="submit" className="button primary"><Save size={17} /> {pending ? 'Сохраняем…' : 'Сохранить вопрос'}</button>
          {question && canDelete && !confirmDelete && (
            <button type="button" className="text-button danger" onClick={() => setConfirmDelete(true)}><Trash2 size={16} /> Удалить</button>
          )}
        </div>
        {confirmDelete && (
          <div className="delete-confirm" role="group" aria-label="Подтверждение удаления">
            <p>Удалить этот вопрос из квиза?</p>
            <button type="button" className="button secondary" onClick={() => setConfirmDelete(false)}>Отмена</button>
            <button type="button" className="button danger-solid" onClick={remove}>Да, удалить</button>
          </div>
        )}
      </fieldset>
    </form>
  );
}

export function Editor({ questions, onQuestions, onBack, busy, onBusy }) {
  const orderedQuestions = getRounds(questions).flatMap((round) => round.questions);
  const [active, setActive] = useState(orderedQuestions[0]?.id ?? null);
  const [formKey, setFormKey] = useState(0);

  function select(id) {
    setActive(id);
    setFormKey((key) => key + 1);
  }

  return (
    <section className="editor-shell">
      <button type="button" className="text-button" disabled={busy} onClick={onBack}><ArrowLeft size={17} /> К управлению игрой</button>
      <div className="editor-heading">
        <h1 tabIndex={-1}>Редактор квиза</h1>
        <p>Вопросы и файлы сохраняются в этом браузере.</p>
      </div>
      <div className="editor-layout">
        <aside className="editor-sidebar" aria-label="Список вопросов">
          <button type="button" className="button secondary new-question" disabled={busy} onClick={() => select(null)}><Plus size={19} /> Новый вопрос</button>
          <ol>
            {orderedQuestions.map((question, index) => {
              const kind = question.photoSequence || question.pictureAnswers ? 'image' : question.media?.kind ?? question.revealMedia?.kind ?? 'text';
              const mode = getAnswerMode(question);
              const label = { match: 'Пары', sequence: 'Порядок', caption: 'Подпись' }[mode] ?? questionFormats[kind];
              const Icon = icons[kind];
              return (
                <li key={question.id}>
                  <button type="button" className="edit-item" aria-current={active === question.id ? 'true' : undefined} disabled={busy} onClick={() => select(question.id)}>
                    <span><small><Icon size={13} /> {index + 1}. {label}</small>{question.prompt}</span>
                    <ChevronRight size={17} aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ol>
        </aside>
        <QuestionForm
          key={formKey}
          question={questions.find(({ id }) => id === active)}
          canDelete={questions.length > 1}
          onBusy={onBusy}
          onSaved={(next, id) => { onQuestions(next); setActive(id); }}
          onDeleted={(next) => { onQuestions(next); select(getRounds(next)[0].questions[0].id); }}
        />
      </div>
    </section>
  );
}
