import { createHash } from 'node:crypto';
import { graphTarget } from '../question42.ts';
import { ATTRIBUTES, canonicalTime, type Attribute, type Dataset, type TextFilters } from './dataset.ts';

const NO_SEARCH: TextFilters = { search: '', attribute: '', attributeMode: 'recorded', attributeValue: '' };
type Query = (text: string, params: unknown[]) => Promise<Record<string, unknown>[]>;

export function parseTextFilters(input: unknown): TextFilters {
  if (!input || typeof input !== 'object') throw new RangeError('Invalid search.');
  const { search, attribute, attributeMode, attributeValue } = input as Partial<TextFilters>;
  if (typeof search !== 'string' || search.length > 200 || (attribute !== '' && !ATTRIBUTES.includes(attribute as Attribute)) ||
    !['recorded', 'missing', 'equals'].includes(attributeMode ?? '') || typeof attributeValue !== 'string' || attributeValue.length > 200) throw new RangeError('Invalid search.');
  return { search: search.trim(), attribute: attribute!, attributeMode: attributeMode!, attributeValue: attributeValue.trim() };
}

export async function publicSnapshot(query: Query, filters: TextFilters = NO_SEARCH) {
  // One statement gives matching IDs, question metadata and response timestamps
  // from one database snapshot. Free-form values never leave this endpoint.
  const rows = await query(`WITH response_times AS (
      SELECT question_id, jsonb_agg(created_at ORDER BY created_at, id) AS times FROM responses GROUP BY question_id
    ), lookup AS (
      SELECT q.*, CASE $2::text WHEN 'relativeDirection' THEN relative_direction WHEN 'valueScore' THEN value_score
        WHEN 'actionValueRating' THEN action_value_rating WHEN 'actionValueScore' THEN action_value_score
        WHEN 'inquiryCondition' THEN inquiry_condition ELSE '' END AS attribute_value FROM questions q
    )
    SELECT q.id, q.created_at, q.category, q.interrogative, q.related_to,
      NULLIF(q.inquiry_condition, '') IS NOT NULL AS assessed, q.inquiry_condition,
      q.relative_direction <> '' AS relative, q.value_score <> '' AS value,
      q.action_value_rating <> '' AS rating, q.action_value_score <> '' AS score,
      COALESCE(r.times, '[]'::jsonb) AS times,
      ($1::text = '' OR strpos(lower(q.question || ' ' || q.answer), lower($1)) > 0) AND
      ($2::text = '' OR CASE $3::text WHEN 'missing' THEN q.attribute_value = ''
        WHEN 'equals' THEN q.attribute_value <> '' AND lower(q.attribute_value) = lower($4)
        ELSE q.attribute_value <> '' END) AS matched
    FROM lookup q LEFT JOIN response_times r ON r.question_id = q.id ORDER BY q.id COLLATE "C"`,
  [filters.search, filters.attribute, filters.attributeMode, filters.attributeValue]);
  const dataset: Dataset = { schema: 1, id: 'public', generator: null, nodes: [], edges: [] };
  const matchIds: string[] = [];
  for (const row of rows) {
    const id = String(row.id);
    const recorded = [row.relative, row.value, row.rating, row.score, row.assessed];
    dataset.nodes.push({ id, createdAt: canonicalTime(row.created_at), category: String(row.category || '') || null,
      interrogative: String(row.interrogative || '') || null, recordedAttributes: ATTRIBUTES.filter((_, i) => recorded[i]),
      responseTimes: (Array.isArray(row.times) ? row.times : []).map(canonicalTime) });
    const target = graphTarget({ relatedTo: typeof row.related_to === 'string' ? row.related_to : null, inquiryCondition: String(row.inquiry_condition || '') });
    if (target && target !== id) dataset.edges.push({ source: id, target, recordedAt: null });
    if (row.matched) matchIds.push(id);
  }
  return { dataset, hash: createHash('sha256').update(JSON.stringify(dataset)).digest('hex'), matchIds: filters.search || filters.attribute ? matchIds : null };
}
