import { CATEGORIES } from '../question42.ts';

export const PARTICIPATION_NOTICE = 'Question42 is an open-science research project. The question, proposed solution or response you contribute, your chosen display name, any selected category and the submission time will be publicly available and downloadable for independent research. You may participate using a name, nickname or anonymously. Accepted contributions cannot be edited or removed through the participant interface.';
export const DOWNLOAD_NOTICE = 'Researchers may download and retain copies of the public dataset.';
export const UNRECORDED_CATEGORY = 'Unrecorded';

function fields(input: Record<string, unknown>, allowed: string[]) {
  if (Object.keys(input).some(key => !allowed.includes(key))) throw new RangeError('This submission includes an unsupported field.');
}

function text(input: Record<string, unknown>, key: string, limit: number, required = false): string {
  const value = input[key];
  if (!required && (value === undefined || value === null)) return '';
  if (typeof value !== 'string' || value.length > limit || value.includes('\0') || !value.isWellFormed() || (required && !value.trim())) {
    throw new RangeError(`Enter a valid ${key} (maximum ${limit} characters).`);
  }
  return value;
}

export function parseQuestionSubmission(input: Record<string, unknown>) {
  fields(input, ['question', 'answer', 'author', 'category', 'requestId']);
  const category = text(input, 'category', 40);
  if (category && !CATEGORIES.some(item => item === category)) throw new RangeError('Select a listed category or leave it unrecorded.');
  const author = text(input, 'author', 80);
  return {
    question: text(input, 'question', 2000, true), answer: text(input, 'answer', 4000),
    author: author.trim() ? author : 'Anonymous', category,
  };
}

export function parseResponseSubmission(input: Record<string, unknown>) {
  fields(input, ['questionId', 'body', 'author', 'requestId']);
  const author = text(input, 'author', 80);
  return { questionId: text(input, 'questionId', 90, true), body: text(input, 'body', 4000, true), author: author.trim() ? author : 'Anonymous' };
}
