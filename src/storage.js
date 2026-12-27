import { newEditionQuestions, starterQuestions } from './questions';

const firstEditionPrompts = new Map([
  ['brest', 'Куда поехал Макс Кул?'],
  ['cinema', 'На сколько забронировали сеанс?'],
  ['quote', 'Кто спустя четыре часа вернул чат к главному вопросу?'],
  ['reconstruction', 'К какому времени Руся предложил собраться?'],
  ['later', 'В восемь планировали собраться. Что Макс написал вечером?'],
  ['verdict', 'Какой из этих финалов точно подтверждён перепиской?'],
]);

const retiredStarterIds = new Set([
  'secret-santa', 'ogonek', 'not-ideas', 'duty-free-author', 'bunker-2024', 'archive-cats',
  'bunker-comeback', 'new-year-checkout', 'new-year-video', 'monday-rap', 'topic-rule',
  'duty-free-order', 'fiero-size', 'archive-down-jacket', 'archive-band-rename', 'archive-latin',
  'archive-pepsi', 'archive-birthday-exit', 'archive-punctuation', 'archive-dance', 'archive-jackbox',
  'holiday-table-book', 'holiday-santa-socks', 'holiday-fireworks', 'holiday-disco-ball',
  'holiday-contest-orders', 'holiday-prize-commission', 'holiday-midnight',
]);

const correctedStarterIds = new Set([
  'first-new-year', 'shadowboxing', 'dance-alibi', 'daiquiri-morning',
  'welcome-to-our-company', 'grill-specialist', 'acting-employee', 'artem-food-empire',
]);

const removedReviewIds = new Set([
  'instagram-three-attempts', 'rent-all-kobrin', 'viva-shawarma-business',
  'viva-gas-station', 'viva-lineup-mc-kul',
]);

const revisedReviewIds = new Set([
  'first-new-year', 'kul-birthday-balloons', 'masha-mom-reaction',
  'kul-couch-before', 'brest-outtake-photo', 'morning-tripod', 'daiquiri-morning',
  'quest-pit-stop',
  'bench-sequel-caption', 'viva-tent-night-report', 'viva-packed-car',
]);

const removedMediaReviewIds = new Set([
  'rental-cover-story', 'potato-portion', 'tiktok-rights', 'pushcha-edit-price',
]);

function applyQuizReview(questions) {
  const revisions = new Map(starterQuestions
    .filter(({ id }) => revisedReviewIds.has(id))
    .map((question) => [question.id, question]));
  return questions
    .filter(({ id }) => !removedReviewIds.has(id))
    .map((question) => revisions.get(question.id) ?? question);
}

function applyPhotoRoundReview(questions) {
  const firstNewYear = starterQuestions.find(({ id }) => id === 'first-new-year');
  const photoOrder = starterQuestions.find(({ id }) => id === 'lake-weekend-photo-order');
  const balloons = starterQuestions.find(({ id }) => id === 'kul-birthday-balloons');
  return questions.filter(({ id }) => id !== 'portrait-outtakes').map((question) => {
    if (question.id === firstNewYear.id) return { ...question, media: firstNewYear.media };
    if (question.id === balloons.id) return { ...question, answers: balloons.answers, correct: balloons.correct };
    if (question.id === photoOrder.id && question.photoSequence?.length === 3) {
      const [first, , last] = question.photoSequence;
      return { ...question, photoSequence: [first, photoOrder.photoSequence[1], last] };
    }
    return question;
  });
}

function applyMediaReview(questions) {
  const { revealMedia } = starterQuestions.find(({ id }) => id === 'morning-tripod');
  const { matchPairs } = starterQuestions.find(({ id }) => id === 'archive-matching-three');
  const wallPhoto = matchPairs.find(({ clue }) => clue === 'Рука у стены').photo;
  return questions.filter(({ id }) => !removedMediaReviewIds.has(id)).map((question) => {
    if (question.id === 'morning-tripod' && question.revealMedia?.source?.endsWith('/morning-tripod.mp4')) {
      return { ...question, revealMedia: { ...question.revealMedia, source: revealMedia.source, layout: revealMedia.layout } };
    }
    if (question.id === 'archive-matching-three' && question.matchPairs) {
      const updatedPairs = question.matchPairs.map((pair) => pair.photo?.source?.endsWith('/archive-wall.webp')
        ? { ...pair, photo: { ...pair.photo, source: wallPhoto.source } }
        : pair);
      return { ...question, matchPairs: updatedPairs };
    }
    return question;
  });
}

function applyArchiveAdditions(questions) {
  const { matchPairs } = starterQuestions.find(({ id }) => id === 'archive-matching-three');
  const teapot = matchPairs.find(({ clue }) => clue === 'Заварник на столе');
  const { revealMedia } = starterQuestions.find(({ id }) => id === 'artur-shot-glasses');
  return questions.map((question) => {
    if (question.id === 'artur-shot-glasses') return { ...question, revealMedia };
    if (question.id === 'archive-matching-three' && question.matchPairs) {
      const updatedPairs = question.matchPairs.map((pair) => pair.photo?.source?.endsWith('/archive-squirrel.webp') ? teapot : pair);
      return { ...question, matchPairs: updatedPairs };
    }
    return question;
  });
}

function updateSavedEdition(questions, addPhotoOrder) {
  const updatedById = new Map(starterQuestions
    .filter(({ id }) => correctedStarterIds.has(id) || id === 'lake-weekend-photo-order')
    .map((question) => [question.id, question]));
  const photoOrder = updatedById.get('lake-weekend-photo-order');
  const updated = questions.map((question) => {
    if (question.id === photoOrder.id) {
      return question.prompt === 'Один выезд на озеро, три улики. Расставь кадры от сборов до развязки.'
        ? { ...question, prompt: photoOrder.prompt }
        : question;
    }
    return updatedById.get(question.id) ?? question;
  });
  if (addPhotoOrder && !updated.some(({ id }) => id === photoOrder.id)) updated.push(photoOrder);

  const photoOrderIndex = updated.findIndex(({ id }) => id === photoOrder.id);
  const shadowboxingIndex = updated.findIndex(({ id }) => id === 'shadowboxing');
  if (shadowboxingIndex >= 0 && shadowboxingIndex < photoOrderIndex) {
    const [portrait] = updated.splice(shadowboxingIndex, 1);
    updated.splice(photoOrderIndex, 0, portrait);
  }
  return updated;
}

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('muhomory-quiz', 13);
    request.onupgradeneeded = (event) => {
      if (event.oldVersion === 0) {
        request.result.createObjectStore('quiz');
        return;
      }

      const store = request.transaction.objectStore('quiz');
      const saved = store.get('questions');
      saved.onsuccess = () => {
        if (!saved.result) return;
        if (event.oldVersion >= 6) {
          const current = event.oldVersion < 8 ? updateSavedEdition(saved.result, event.oldVersion === 6) : saved.result;
          const ids = new Set(current.map(({ id }) => id));
          const additions = event.oldVersion < 9 ? newEditionQuestions.filter(({ id }) => !ids.has(id)) : [];
          const questions = [...current, ...additions];
          const reviewed = event.oldVersion < 10 ? applyQuizReview(questions) : questions;
          const photosReviewed = event.oldVersion < 11 ? applyPhotoRoundReview(reviewed) : reviewed;
          const mediaReviewed = event.oldVersion < 12 ? applyMediaReview(photosReviewed) : photosReviewed;
          store.put(applyArchiveAdditions(mediaReviewed), 'questions');
          return;
        }
        const kept = new Map(saved.result
          .filter(({ id, prompt }) => !retiredStarterIds.has(id) && firstEditionPrompts.get(id) !== prompt)
          .map((question) => [question.id, question]));
        const refreshed = starterQuestions.map((question) => {
          const savedQuestion = kept.get(question.id);
          kept.delete(question.id);
          return savedQuestion ?? question;
        });
        const reviewed = applyPhotoRoundReview(applyQuizReview([...refreshed, ...kept.values()]));
        store.put(applyArchiveAdditions(applyMediaReview(reviewed)), 'questions');
      };
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function accessQuestions(update) {
  const database = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction('quiz', update ? 'readwrite' : 'readonly');
      const store = transaction.objectStore('quiz');
      const request = store.get('questions');
      let questions;
      let updateError;
      transaction.oncomplete = () => resolve(questions);
      transaction.onabort = () => reject(updateError ?? transaction.error);
      request.onsuccess = () => {
        questions = request.result ?? starterQuestions;
        if (update) {
          try {
            questions = update(questions);
            store.put(questions, 'questions');
          } catch (error) {
            updateError = error;
            transaction.abort();
          }
        }
      };
    });
  } finally {
    database.close();
  }
}

export function loadQuestions() {
  return accessQuestions();
}

export function saveQuestion(question) {
  return accessQuestions((questions) => {
    if (questions.some(({ id }) => id === question.id)) {
      return questions.map((item) => item.id === question.id ? question : item);
    }
    return [...questions, question];
  });
}

export function deleteQuestion(id) {
  return accessQuestions((questions) => {
    if (questions.length === 1) throw new Error('В квизе должен остаться хотя бы один вопрос.');
    return questions.filter((question) => question.id !== id);
  });
}
