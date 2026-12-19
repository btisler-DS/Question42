import { CATEGORIES, INTERROGATIVES, type Question, type ResponseEntry } from '../question42.ts';

export const ATTRIBUTE_LABELS = {
  relativeDirection: 'Relative direction', valueScore: 'Value score', actionValueRating: 'Action value rating',
  actionValueScore: 'Action value score', inquiryCondition: 'Inquiry assessment',
} as const;
export type Attribute = keyof typeof ATTRIBUTE_LABELS;
export const ATTRIBUTES = Object.keys(ATTRIBUTE_LABELS) as Attribute[];
export type Observation = {
  id: string; createdAt: string | null; category: string | null; interrogative: string | null;
  recordedAttributes: Attribute[]; responseTimes: (string | null)[];
  content?: { question: Question; responses: ResponseEntry[] };
};
export type Connection = { source: string; target: string; recordedAt: string | null };
export const SYNTHETIC_SIZES = [100, 1000, 10000] as const;
export type SyntheticSize = typeof SYNTHETIC_SIZES[number];
export type DatasetChoice = 'public' | `synthetic-${SyntheticSize}`;
export type Dataset = { schema: 1; id: DatasetChoice; generator: string | null; nodes: Observation[]; edges: Connection[] };
export type Snapshot = { dataset: Dataset; hash: string };
export type TextFilters = { search: string; attribute: Attribute | ''; attributeMode: 'recorded' | 'missing' | 'equals'; attributeValue: string };

export function canonicalTime(value: unknown): string | null {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(value)) return null;
  const day = value.slice(0, 10);
  const date = new Date(`${day}T00:00:00.000Z`);
  if (!Number.isFinite(date.valueOf()) || date.toISOString().slice(0, 10) !== day) return null;
  const time = new Date(value);
  return Number.isFinite(time.valueOf()) ? time.toISOString() : null;
}

export async function snapshotHash(dataset: Dataset) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(dataset)));
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');
}

const terrains = [
  ['garden', 'compost', 'soil', 'seed'], ['transit', 'bus', 'station', 'commute'], ['education', 'school', 'students', 'learning'],
  ['housing', 'rent', 'neighborhood', 'shelter'], ['archives', 'museum', 'history', 'records'], ['water', 'river', 'rain', 'conservation'],
  ['design', 'studio', 'sketch', 'color'], ['community', 'volunteer', 'meeting', 'support'],
];
const prompts = ['could investigate', 'would improve', 'could document', 'could revisit', 'might test', 'might change'];
const syntheticTime = (offset: number) => new Date(Date.UTC(2024, 0, 1) + offset * 3600000).toISOString();

export function makeSyntheticDataset(size: SyntheticSize): Dataset {
  const idAt = (i: number) => `S${String(i + 1).padStart(5, '0')}`;
  const nodes: Observation[] = [];
  const edges: Connection[] = [];
  for (let i = 0; i < size; i++) {
    const group = Math.floor(i / 12);
    const slot = i % 12;
    const [topic, ...words] = terrains[group % terrains.length];
    const interrogative = INTERROGATIVES[i % INTERROGATIVES.length];
    const id = idAt(i);
    const createdAt = syntheticTime(i * 4 + i % 3);
    // Each block contains two trees, two isolates and cross-category links.
    const parentSlot = [null, 0, 0, 1, 1, 2, 3, 0, null, null, 9, null][slot];
    const relatedTo = parentSlot === null ? null : idAt(group * 12 + parentSlot);
    const inquiryCondition = relatedTo && i % 19 === 0 ? 'Invalid Erotetic Inference' : '';
    if (relatedTo && !inquiryCondition) edges.push({ source: id, target: relatedTo, recordedAt: syntheticTime(i * 4 + i % 3 + (i % 5) * 8) });
    const question: Question = {
      id, question: `${interrogative} ${prompts[i % prompts.length]} ${topic} around ${words[slot % words.length]}?`,
      answer: i % 5 ? `Compare two observations about ${topic} and ${words[slot % words.length]} before deciding.` : '',
      author: `Synthetic contributor ${i % 11 + 1}`, category: CATEGORIES[(group + slot) % CATEGORIES.length],
      interrogative: i % 13 ? interrogative : '', relativeDirection: i % 4 ? ['Local', 'Regional', 'Community'][i % 3] : '',
      valueScore: i % 3 ? String(i % 7 + 1) : '', actionValueRating: i % 6 ? ['Low', 'Medium', 'High'][i % 3] : '',
      actionValueScore: i % 7 ? String(i % 9 + 1) : '', inquiryCondition, relatedTo, relatedQuestion: null, createdAt, responseCount: i % 2 ? 2 : 0,
    };
    const responses = Array.from({ length: question.responseCount }, (_, j): ResponseEntry => ({
      id: `${id}-R${j + 1}`, questionId: id, author: `Synthetic responder ${j + 1}`,
      body: `Consider another observation about ${words[(slot + j) % words.length]}.`,
      relativeConnection: j ? 'Alternative perspective' : '', createdAt: syntheticTime(i * 4 + (j + 1) * 25),
    }));
    nodes.push({ id, createdAt, category: question.category, interrogative: question.interrogative || null,
      recordedAttributes: ATTRIBUTES.filter(key => Boolean(question[key])), responseTimes: responses.map(r => r.createdAt), content: { question, responses } });
  }
  return { schema: 1, id: `synthetic-${size}`, generator: 'question42-fixture@1', nodes, edges };
}

export function matchesSynthetic(node: Observation, filters: TextFilters) {
  const q = node.content?.question;
  if (!q) return false;
  if (filters.search.trim() && !`${q.question} ${q.answer}`.toLowerCase().includes(filters.search.trim().toLowerCase())) return false;
  if (!filters.attribute) return true;
  const value = q[filters.attribute];
  if (filters.attributeMode === 'missing') return !value;
  if (filters.attributeMode === 'recorded') return Boolean(value);
  return Boolean(value) && value.toLowerCase() === filters.attributeValue.trim().toLowerCase();
}
