import { archiveQuestions } from './archive-questions';
import { expandedQuestions } from './expanded-questions';
import { vivaQuestions } from './viva-questions';

export const questionFormats = {
  text: 'Текст',
  image: 'Фото',
  video: 'Видео',
  audio: 'Голосовое',
  circle: 'Кружочек',
};

export const starterQuestions = [...archiveQuestions, ...expandedQuestions, ...vivaQuestions];
export const newEditionQuestions = [...expandedQuestions, ...vivaQuestions];
