import type { CollectionStats, Question, ResponseEntry } from './question42';

type Query = (text: string, params?: unknown[]) => Promise<Record<string, unknown>[]>;
type Cursor = {createdAt: string; id: string};
type PageOptions = {category: string; search: string; top: boolean; cursor: Cursor | null; publishedOnly?: boolean};
const PAGE_SIZE = 42;
const REPLY_PAGE_SIZE = 50;

const questionColumns = `q.id, q.question, q.answer, q.author, q.category, q.interrogative,
  q.relative_direction AS "relativeDirection", q.value_score AS "valueScore",
  q.action_value_rating AS "actionValueRating", q.action_value_score AS "actionValueScore",
  q.related_to AS "relatedTo", q.inquiry_condition AS "inquiryCondition",
  q.created_at AS "createdAt", related.question AS "relatedQuestion"`;
export const replyColumns = 'id, question_id AS "questionId", author, body, relative_connection AS "relativeConnection", created_at AS "createdAt"';
const searchCondition = `($1 = '' OR q.category = CASE WHEN $1 = 'Unrecorded' THEN '' ELSE $1 END) AND ($2 = '' OR
  strpos(lower(concat_ws(' ', q.question, q.answer, q.author, q.category)), lower($2)) > 0)`;
const publishedQuestion = "EXISTS (SELECT 1 FROM q42_publication_observations p WHERE p.kind = 'question' AND p.record_id = q.id)";
const publishedResponse = "EXISTS (SELECT 1 FROM q42_publication_observations p WHERE p.kind = 'response' AND p.record_id = r.id)";
const eligibleQuestion = (enabled: boolean) => enabled ? ` AND ${publishedQuestion}` : '';
const eligibleResponse = (enabled: boolean) => enabled ? ` AND ${publishedResponse}` : '';

export function decodeCursor(text: string | null): Cursor | null {
  if (text === null) return null;
  if (text.length > 512 || !/^[A-Za-z0-9_-]+$/.test(text)) throw new RangeError('Invalid page cursor.');
  try {
    const value = JSON.parse(Buffer.from(text, 'base64url').toString('utf8')) as Partial<Cursor>;
    if (typeof value?.id !== 'string' || !value.id.length || value.id.length > 90 ||
        typeof value.createdAt !== 'string' || !value.createdAt.length || value.createdAt.length > 64) throw Error();
    return {id: value.id, createdAt: value.createdAt};
  } catch {
    throw new RangeError('Invalid page cursor.');
  }
}

function page<T extends Cursor>(rows: T[], size: number) {
  const items = rows.slice(0, size);
  const last = items[items.length - 1];
  return {
    items,
    nextCursor: rows.length > size && last
      ? Buffer.from(JSON.stringify({createdAt: last.createdAt, id: last.id})).toString('base64url')
      : null,
  };
}

export async function questionPage(query: Query, options: PageOptions) {
  const {category, search, top, cursor, publishedOnly = false} = options;
  const questionScope = eligibleQuestion(publishedOnly);
  const responseScope = eligibleResponse(publishedOnly);
  if (top) {
    const rows = await query(`SELECT ${questionColumns}, counts.total AS "responseCount"
      FROM questions q LEFT JOIN questions related ON related.id = q.related_to
      CROSS JOIN LATERAL (SELECT count(*)::int AS total FROM responses r WHERE question_id = q.id${responseScope}) counts
      WHERE ${searchCondition}${questionScope} ORDER BY counts.total DESC, q.created_at DESC, q.id DESC LIMIT $3`,
    [category, search, PAGE_SIZE]);
    return {items: rows as Question[], nextCursor: null};
  }
  // Page the questions first. Counting responses only for the page keeps normal browsing bounded.
  const rows = await query(`WITH selected AS (
    SELECT q.* FROM questions q WHERE ${searchCondition}${questionScope}
    AND ($3::text IS NULL OR (q.created_at, q.id) < ($3::text, $4::text))
    ORDER BY q.created_at DESC, q.id DESC LIMIT $5
  )
  SELECT ${questionColumns}, (SELECT count(*)::int FROM responses r WHERE question_id = q.id${responseScope}) AS "responseCount"
  FROM selected q LEFT JOIN questions related ON related.id = q.related_to
  ORDER BY q.created_at DESC, q.id DESC`, [category, search, cursor?.createdAt ?? null, cursor?.id ?? null, PAGE_SIZE + 1]);
  return page(rows as Question[], PAGE_SIZE);
}

export async function findQuestion(query: Query, id: string, publishedOnly = false) {
  const rows = await query(`SELECT ${questionColumns},
    (SELECT count(*)::int FROM responses r WHERE question_id = q.id${eligibleResponse(publishedOnly)}) AS "responseCount"
    FROM questions q LEFT JOIN questions related ON related.id = q.related_to WHERE q.id = $1${eligibleQuestion(publishedOnly)}`, [id]);
  return (rows[0] as Question | undefined) ?? null;
}

export async function responsePage(query: Query, id: string, cursor: Cursor | null, publishedOnly = false) {
  const rows = await query(`SELECT ${replyColumns} FROM responses r WHERE question_id = $1${eligibleResponse(publishedOnly)}
    AND ($2::text IS NULL OR (created_at, id) < ($2::text, $3::text))
    ORDER BY created_at DESC, id DESC LIMIT $4`, [id, cursor?.createdAt ?? null, cursor?.id ?? null, REPLY_PAGE_SIZE + 1]);
  return page(rows as ResponseEntry[], REPLY_PAGE_SIZE);
}

export async function collectionStats(query: Query, publishedOnly = false) {
  const questionScope = eligibleQuestion(publishedOnly), responseScope = eligibleResponse(publishedOnly);
  const rows = await query(`SELECT (SELECT count(*)::int FROM questions q WHERE true${questionScope}) AS questions,
    (SELECT count(*)::int FROM responses r WHERE true${responseScope}) AS responses,
    (SELECT COALESCE(jsonb_object_agg(category, total), '{}'::jsonb) FROM
      (SELECT category, count(*)::int AS total FROM questions q WHERE true${questionScope} GROUP BY category) totals) AS categories`);
  return rows[0] as CollectionStats;
}
