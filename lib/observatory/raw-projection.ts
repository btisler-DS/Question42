import type { RawObservations } from './observations.ts';
import { validateRaw } from './releases.ts';

type Query = (sql: string, params: unknown[]) => Promise<Record<string, unknown>[]>;

// This helper accepts explicit, independently approved IDs. The Gateway never
// calls it, and the helper makes no eligibility decision from public visibility.
export async function projectApprovedObservations(query: Query, questionIds: string[], responseIds: string[]): Promise<RawObservations> {
  const questions = new Set(questionIds), responses = new Set(responseIds);
  if (questions.size !== questionIds.length || responses.size !== responseIds.length) throw new Error('Approved ID lists contain duplicates.');
  const [row] = await query(`SELECT
    (SELECT COALESCE(json_agg(q ORDER BY q.id COLLATE "C"), '[]'::json)
     FROM (SELECT id, question, answer, author, category, created_at FROM questions WHERE id = ANY($1::text[])) q) AS questions,
    (SELECT COALESCE(json_agg(r ORDER BY r.id COLLATE "C"), '[]'::json)
     FROM (SELECT id, question_id, body, author, created_at FROM responses
           WHERE id = ANY($2::text[]) AND question_id = ANY($1::text[])) r) AS responses`, [questionIds, responseIds]);
  if (!row || !Array.isArray(row.questions) || !Array.isArray(row.responses) ||
      row.questions.length !== questions.size || row.responses.length !== responses.size) {
    throw new Error('Approved IDs are unavailable or a response source is outside the approved set.');
  }
  const raw: RawObservations = {
    questions: row.questions.map(record => ({
      questionId: record.id, originalQuestion: record.question, proposedSolution: record.answer, displayName: record.author,
      category: record.category === '' ? null : record.category, submittedAt: record.created_at,
    })),
    responses: row.responses.map(record => ({
      responseId: record.id, sourceQuestionId: record.question_id, responseText: record.body, displayName: record.author, submittedAt: record.created_at,
    })),
  };
  validateRaw(raw);
  return raw;
}
