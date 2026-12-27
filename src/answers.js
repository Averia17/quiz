export function normalizeAnswer(text) {
  return text.toLowerCase().replaceAll('ё', 'е').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

export function getAnswerMode(question) {
  if (question?.mode) return question.mode;
  if (question?.photoSequence?.length || question?.chatSequence?.length) return 'sequence';
  if (question?.matchPairs?.length) return 'match';
  if (question?.captionPrompt) return 'caption';
  if (question?.acceptedAnswers?.length) return 'open';
  return 'choice';
}

export function correctAnswer(question) {
  const sequence = question.photoSequence ?? question.chatSequence;
  if (sequence?.length) return sequence.map(({ title }) => title).join(' → ');
  if (question.matchPairs?.length) return question.matchPairs.map(({ answer }) => answer).join(' · ');
  if (question.captionPrompt) return 'Подпись команды';
  return question.acceptedAnswers?.[0] ?? question.answers[question.correct];
}

export function answerOutcome(question, { picked, written, photoOrder, links }) {
  const sequence = question.photoSequence ?? question.chatSequence;
  const mode = getAnswerMode(question);
  let matches;

  if (mode === 'sequence' || mode === 'match') {
    const order = mode === 'sequence' ? photoOrder : links;
    const length = mode === 'sequence' ? sequence.length : question.matchPairs.length;
    if (!Array.isArray(order) || order.length !== length || new Set(order).size !== length
      || !order.every((position) => Number.isInteger(position) && position >= 0 && position < length)) return null;
    matches = order.every((position, index) => position === index);
  } else if (mode === 'open' || mode === 'caption') {
    if (typeof written !== 'string' || written.length > 180) return null;
    const normalized = normalizeAnswer(written);
    if (!normalized) return null;
    matches = mode === 'caption' || question.acceptedAnswers.some((value) => normalizeAnswer(value) === normalized);
  } else {
    if (!Number.isInteger(picked) || picked < 1 || picked > question.answers.length) return null;
    matches = picked === question.correct + 1;
  }
  return matches ? 'correct' : 'incorrect';
}
