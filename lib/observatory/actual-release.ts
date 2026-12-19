import { createHash } from 'node:crypto';
import { QUESTION_FIELDS, RESPONSE_FIELDS, SCHEMA, summarize, type ActualReleaseId, type RawObservations } from './observations.ts';
import { fingerprint, validateRaw } from './releases.ts';

type Query = (sql: string, params?: unknown[]) => Promise<Record<string, unknown>[]>;
const sha = (text: string) => createHash('sha256').update(text, 'utf8').digest('hex');
const genesis = sha('question42-observations@1:actual-v1:0');

export async function publicationHead(query: Query): Promise<ActualReleaseId | null> {
  const [row] = await query(`SELECT coalesce((SELECT max(ordinal) FROM q42_publication_observations), 0)::text AS revision
    FROM q42_publication_baseline WHERE singleton`);
  return row ? `actual-v1-${String(row.revision)}` : null;
}

export async function readActualRelease(query: Query, release: ActualReleaseId) {
  const revision = release.slice('actual-v1-'.length);
  const [cut] = await query(`SELECT to_char(coalesce(o.published_at,b.activated_at) AT TIME ZONE 'UTC',
      'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS cutoff, o.chain_sha
    FROM q42_publication_baseline b LEFT JOIN q42_publication_observations o ON o.ordinal = $1::bigint
    WHERE b.singleton AND ($1::bigint = 0 OR o.ordinal IS NOT NULL)`, [revision]);
  if (!cut) return null;
  const raw: RawObservations = { questions: [], responses: [] };
  let previous = BigInt(0);
  let chain = genesis;
  while (previous < BigInt(revision)) {
    const records = await query(`SELECT ordinal::text, kind, payload::text AS stored,
      payload_sha, chain_sha FROM q42_publication_observations o
      WHERE o.ordinal > $1::bigint AND o.ordinal <= $2::bigint ORDER BY o.ordinal LIMIT 200`, [String(previous), revision]);
    if (!records.length) throw new Error('The immutable release is incomplete.');
    for (const row of records) {
      const ordinal = BigInt(String(row.ordinal));
      const stored = String(row.stored);
      const hash = sha(stored);
      chain = sha(`${chain}:${hash}`);
      if (ordinal !== previous + BigInt(1) || row.payload_sha !== hash || row.chain_sha !== chain) throw new Error('The observation chain did not verify.');
      const p = JSON.parse(stored);
      if (row.kind === 'question') {
        if (Object.keys(p).length !== QUESTION_FIELDS.length) throw new Error('Unexpected question fields.');
        raw.questions.push({questionId:p.questionId, originalQuestion:p.originalQuestion, proposedSolution:p.proposedSolution,
          displayName:p.displayName, category:p.category, submittedAt:p.submittedAt});
      } else if (row.kind === 'response') {
        if (Object.keys(p).length !== RESPONSE_FIELDS.length) throw new Error('Unexpected response fields.');
        raw.responses.push({responseId:p.responseId, sourceQuestionId:p.sourceQuestionId, responseText:p.responseText,
          displayName:p.displayName, submittedAt:p.submittedAt});
      } else throw new Error('Unknown observation kind.');
      previous = ordinal;
    }
  }
  if (chain !== (cut.chain_sha ?? genesis)) throw new Error('The pinned release fingerprint did not verify.');
  validateRaw(raw);
  const { categories, days, ...counts } = summarize(raw);
  return { raw, manifest: { release, schema: SCHEMA, version: 1, revision, source: 'actual' as const,
    sha256: fingerprint(raw), observationChainSha256: chain, counts, categories,
    activityFrom: days[0]?.day ?? null, activityThrough: days.at(-1)?.day ?? null,
    cutoff: String(cut.cutoff), questionFields: QUESTION_FIELDS, responseFields: RESPONSE_FIELDS,
    contentEncoding: 'UTF-8 JSON; object field order as documented; no insignificant whitespace',
    environment: 'Eligible Question42 participant observations admitted under the public notice',
  } };
}
