import { MapPin, MessageSquareQuote, PartyPopper, Tent } from 'lucide-react';

const media = `${import.meta.env.BASE_URL}media/`;

export const rounds = [
  {
    id: 'legends', Icon: MessageSquareQuote, title: 'Мемы нашего чата',
    description: 'Локальные шутки и истории из переписки.',
    introLine: 'Всё под контролем. Насколько это вообще возможно на одном диване.',
    introMedia: { kind: 'image', source: `${media}intro-legends.webp`, description: 'Друзья навалились друг на друга на диване в разноцветном свете', layout: 'portrait' },
    questionIds: [
      'archive-shop', 'acting-employee', 'artem-food-empire', 'shadowboxing', 'dance-alibi', 'archive-matching-three',
    ],
  },
  {
    id: 'occasions', Icon: PartyPopper, title: 'Праздники по-мухоморски',
    description: 'Дни рождения, Новый год и другие поводы собраться.',
    introLine: 'Дед Мороз вышел проверить, все ли добрались.',
    introMedia: { kind: 'image', source: `${media}intro-holiday.webp`, description: 'Человек в шапке и бороде Деда Мороза на улице', layout: 'portrait' },
    questionIds: [
      'first-new-year', 'new-year-neutral-ground', 'artur-shot-glasses', 'grill-specialist',
      'kul-birthday-balloons', 'masha-mom-reaction', 'paparazzi-matching', 'daiquiri-morning', 'kul-couch-before',
    ],
  },
  {
    id: 'outings', Icon: MapPin, title: 'Куда нас занесло',
    description: 'Выезды с непредсказуемым маршрутом.',
    introMedia: { kind: 'image', source: `${media}intro-outings.webp`, description: 'Друзья смеются на общем фото рядом с деревянной беседкой' },
    questionIds: [
      'pushcha-table-location', 'brest-outtake-photo', 'morning-tripod',
      'lake-weekend-photo-order', 'welcome-to-our-company', 'bench-sequel-caption', 'quest-pit-stop',
    ],
  },
  {
    id: 'viva', Icon: Tent, title: 'Viva Braslav',
    description: 'Палатки, легенды лагеря и фестивальный будильник.',
    introLine: 'Шатёр в багажнике. Маша уже ведёт репортаж.',
    introMedia: { kind: 'video', source: `${media}viva-intro.mp4`, poster: `${media}viva-fireworks.webp`, description: 'Салют над кемпингом из архива Viva Braslav' },
    questionIds: ['viva-packed-car', 'viva-sleeping-bag-audition', 'viva-tent-night-report', 'viva-camp-alarm'],
  },
];

const questionPlacements = new Map(rounds.flatMap(({ id, questionIds }) =>
  questionIds.map((questionId) => [questionId, id])
));

const legacyRounds = new Map([
  ['photos', 'outings'], ['air', 'legends'], ['context', 'legends'],
  ['recall', 'legends'], ['authors', 'legends'], ['new-year', 'occasions'],
]);

export function getRoundId(question) {
  if (rounds.some(({ id }) => id === question.round)) return question.round;
  return questionPlacements.get(question.id) ?? legacyRounds.get(question.round)
    ?? (question.photoSequence?.length || question.media?.kind === 'image' ? 'outings' : 'legends');
}

export function getRounds(questions) {
  return rounds.map(({ questionIds, ...round }) => {
    const remaining = new Map(questions.filter((question) => getRoundId(question) === round.id)
      .map((question) => [question.id, question]));
    const ordered = [];
    for (const id of questionIds) {
      if (!remaining.has(id)) continue;
      ordered.push(remaining.get(id));
      remaining.delete(id);
    }
    return { ...round, questions: [...ordered, ...remaining.values()] };
  }).filter((round) => round.questions.length);
}
