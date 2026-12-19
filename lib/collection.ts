import type { CollectionStats, Question, ResponseEntry } from './question42';

type Query = (text: string, params?: unknown[]) => Promise<Record<string, unknown>[]>;
type Cursor = {createdAt: string; id: string};
type PageOptions = {category: string; search: string; top: boolean; cursor: Cursor | null};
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
  const {category, search, top, cursor} = options;
  if (top) {
    const rows = await query(`SELECT ${questionColumns}, counts.total AS "responseCount"
      FROM questions q LEFT JOIN questions related ON related.id = q.related_to
      CROSS JOIN LATERAL (SELECT count(*)::int AS total FROM responses WHERE question_id = q.id) counts
      WHERE ${searchCondition} ORDER BY counts.total DESC, q.created_at DESC, q.id DESC LIMIT $3`,
    [category, search, PAGE_SIZE]);
    return {items: rows as Question[], nextCursor: null};
  }
  // Page the questions first. Counting responses only for the page keeps normal browsing bounded.
  const rows = await query(`WITH selected AS (
    SELECT q.* FROM questions q WHERE ${searchCondition}
    AND ($3::text IS NULL OR (q.created_at, q.id) < ($3::text, $4::text))
    ORDER BY q.created_at DESC, q.id DESC LIMIT $5
  )
  SELECT ${questionColumns}, (SELECT count(*)::int FROM responses WHERE question_id = q.id) AS "responseCount"
  FROM selected q LEFT JOIN questions related ON related.id = q.related_to
  ORDER BY q.created_at DESC, q.id DESC`, [category, search, cursor?.createdAt ?? null, cursor?.id ?? null, PAGE_SIZE + 1]);
  return page(rows as Question[], PAGE_SIZE);
}

export async function findQuestion(query: Query, id: string) {
  const rows = await query(`SELECT ${questionColumns},
    (SELECT count(*)::int FROM responses WHERE question_id = q.id) AS "responseCount"
    FROM questions q LEFT JOIN questions related ON related.id = q.related_to WHERE q.id = $1`, [id]);
  return (rows[0] as Question | undefined) ?? null;
}

export async function responsePage(query: Query, id: string, cursor: Cursor | null) {
  const rows = await query(`SELECT ${replyColumns} FROM responses WHERE question_id = $1
    AND ($2::text IS NULL OR (created_at, id) < ($2::text, $3::text))
    ORDER BY created_at DESC, id DESC LIMIT $4`, [id, cursor?.createdAt ?? null, cursor?.id ?? null, REPLY_PAGE_SIZE + 1]);
  return page(rows as ResponseEntry[], REPLY_PAGE_SIZE);
}

export async function collectionStats(query: Query) {
  const rows = await query(`SELECT (SELECT count(*)::int FROM questions) AS questions,
    (SELECT count(*)::int FROM responses) AS responses,
    (SELECT COALESCE(jsonb_object_agg(category, total), '{}'::jsonb) FROM
      (SELECT category, count(*)::int AS total FROM questions GROUP BY category) totals) AS categories`);
  return rows[0] as CollectionStats;
}
