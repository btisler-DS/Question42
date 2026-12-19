import type { Question, ResponseEntry } from './question42';

export function exchangeQuestion({ id, question, answer, author, category, createdAt, responseCount }: Question) {
  return { id, question, answer, author, category, createdAt, responseCount };
}

export function exchangeResponse({ id, questionId, author, body, createdAt }: ResponseEntry) {
  return { id, questionId, author, body, createdAt };
}

export type ExchangeQuestion = ReturnType<typeof exchangeQuestion>;
export type ExchangeResponse = ReturnType<typeof exchangeResponse>;
