import { createHash } from 'node:crypto';
import { CATEGORIES } from '../question42.ts';
import { makeReferenceFixture, REFERENCE_CUTOFF } from './fixture.ts';
import { QUESTION_FIELDS, RESPONSE_FIELDS, SCHEMA, SYNTHETIC_RELEASES, summarize, type RawObservations, type ReleaseId } from './observations.ts';

export const FINGERPRINTS: Record<ReleaseId, string> = {
  'reference-100-v1': 'cc5ec243bc63fca25b1faddd699cd34e97010a0e4f1835071f5a9e5aeff9301e',
  'reference-1000-v1': 'c9e4e022da3fb5aed57d2b82e9ad10ee8b8154ade807b16cd191e17a98722071',
  'reference-10000-v1': '3ae8ea955ea47c1c9dfef8466a4c61f2b90f7dfd10d9aa6be5256a9cfae3ec9d',
};
const sizes: Record<ReleaseId, number> = { 'reference-100-v1': 100, 'reference-1000-v1': 1_000, 'reference-10000-v1': 10_000 };

export function fingerprint(value: unknown) {
  return createHash('sha256').update(JSON.stringify(value), 'utf8').digest('hex');
}

function validateFields(row: object, fields: readonly string[]) {
  const keys = Object.keys(row);
  if (keys.length !== fields.length || !fields.every((key, index) => keys[index] === key)) {
    throw new Error('Observation fields do not match the canonical schema and order.');
  }
  for (const [key, value] of Object.entries(row)) {
    if (key === 'category' && value === null) continue;
    if (typeof value !== 'string' || !value.isWellFormed() || value.includes('\0')) throw new Error('Invalid observation value.');
  }
}

function timestamp(value: string) {
  return /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value)
    && Number.isFinite(Date.parse(value)) && value === new Date(value).toISOString();
}

export function validateRaw(raw: RawObservations) {
  if (Object.keys(raw).join(',') !== 'questions,responses' || !Array.isArray(raw.questions) || !Array.isArray(raw.responses)) {
    throw new Error('A raw artifact contains only ordered question and response collections.');
  }
  const questions = new Set<string>(), responses = new Set<string>();
  for (const row of raw.questions) {
    validateFields(row, QUESTION_FIELDS);
    if (!row.questionId || questions.has(row.questionId) || !row.originalQuestion.trim() || !row.displayName.trim() || !timestamp(row.submittedAt)
      || (row.category !== null && !CATEGORIES.some(category => category === row.category))) throw new Error('Invalid question observation.');
    questions.add(row.questionId);
  }
  for (const row of raw.responses) {
    validateFields(row, RESPONSE_FIELDS);
    if (!row.responseId || responses.has(row.responseId) || !questions.has(row.sourceQuestionId) || !row.responseText.trim() || !row.displayName.trim() || !timestamp(row.submittedAt)) {
      throw new Error('Invalid response observation or missing source question.');
    }
    responses.add(row.responseId);
  }
}

export type Publication = { lineage: string; version: number; kind: 'synthetic' | 'isolated'; raw: RawObservations };

export function verifyAppendOnly(previous: Publication, trustedPreviousHash: string, candidate: Publication) {
  if (candidate.kind !== previous.kind || candidate.lineage !== previous.lineage || candidate.version !== previous.version + 1) {
    throw new Error('Publication must advance the same dataset lineage and source kind.');
  }
  validateRaw(previous.raw);
  validateRaw(candidate.raw);
  if (fingerprint(previous.raw) !== trustedPreviousHash) throw new Error('Published predecessor does not match its trusted fingerprint.');
  const questions = new Map(candidate.raw.questions.map(row => [row.questionId, row]));
  const responses = new Map(candidate.raw.responses.map(row => [row.responseId, row]));
  for (const row of previous.raw.questions) if (fingerprint(questions.get(row.questionId) ?? null) !== fingerprint(row)) throw new Error('A previously published question changed or is missing.');
  for (const row of previous.raw.responses) if (fingerprint(responses.get(row.responseId) ?? null) !== fingerprint(row)) throw new Error('A previously published response changed or is missing.');
  const added = { questions: questions.size - previous.raw.questions.length, responses: responses.size - previous.raw.responses.length };
  if (added.questions + added.responses === 0) throw new Error('The successor must add observations.');
  return { added, fingerprint: fingerprint(candidate.raw) };
}

function load(id: ReleaseId) {
  const raw = makeReferenceFixture(sizes[id]);
  validateRaw(raw);
  const sha256 = fingerprint(raw);
  if (sha256 !== FINGERPRINTS[id]) throw new Error('The synthetic release does not match its pinned fingerprint.');
  for (const record of raw.questions) Object.freeze(record);
  for (const record of raw.responses) Object.freeze(record);
  Object.freeze(raw.questions);
  Object.freeze(raw.responses);
  Object.freeze(raw);
  const { categories, days, ...counts } = summarize(raw);
  return { raw, manifest: { release: id, schema: SCHEMA, version: 1, source: 'synthetic' as const,
    generator: 'observatory-reference@1', sha256, counts, categories,
    activityFrom: days[0].day, activityThrough: days[days.length - 1].day,
    cutoff: id === 'reference-100-v1' ? REFERENCE_CUTOFF : days[days.length - 1].day + 'T23:59:59.999Z',
    questionFields: QUESTION_FIELDS, responseFields: RESPONSE_FIELDS,
    contentEncoding: 'UTF-8 JSON; object field order as documented; no insignificant whitespace',
    environment: 'Synthetic reference fixture; no participant or operational data',
  } };
}

type Release = ReturnType<typeof load>;
const cache = new Map<ReleaseId, Release>();
export function getRelease(id: string) {
  const key = SYNTHETIC_RELEASES.find(item => item === id);
  if (!key) return null;
  const existing = cache.get(key);
  if (existing) return existing;
  const release = load(key);
  cache.set(key, release);
  return release;
}
