import { ATTRIBUTES, SYNTHETIC_SIZES, makeSyntheticDataset, snapshotHash, type Dataset, type DatasetChoice, type Snapshot, type SyntheticSize } from './dataset.ts';
import { EMPTY_FILTERS, histogram, type Filters, type Graph, type Scope, type measurements } from './graph.ts';
import { LAYOUT } from './layout.ts';
import { METHODS, type MethodId, type MethodRun } from './methods.ts';

export const COLOR_OPTIONS = ['Category', 'Interrogative', 'Component', 'Response count', 'Degree'] as const;
export const SIZE_OPTIONS = ['Uniform', 'Responses', 'Degree', 'In-degree centrality'] as const;
export type ViewConfig = { seed: number; color: typeof COLOR_OPTIONS[number]; size: typeof SIZE_OPTIONS[number]; derived: boolean; communities: boolean };
export const DEFAULT_VIEW: ViewConfig = { seed: LAYOUT.seed, color: 'Category', size: 'Degree', derived: true, communities: true };
export type InvestigationState = { choice: DatasetChoice; filters: Filters; day: string; compareDay: string; selected: string[];
  scope: Scope; view: ViewConfig; method: MethodId; parameters: Record<string, number> };
export type Stats = ReturnType<typeof measurements>;
type SavedMethod = { id: MethodId; version: string; parameters: Record<string, number>; summary: Record<string, unknown>; resultHash: string };
export type Investigation = {
  schema: 1; id: string; createdAt: string; question: string; notes: string; state: InvestigationState; source: { id: DatasetChoice; hash: string; generator: string | null };
  observations: string[]; measurements: Stats; methods: SavedMethod[];
};
export const INVESTIGATION_STORAGE = 'question42.investigations.v1';

export function sizeFor(choice: DatasetChoice): SyntheticSize | null {
  return SYNTHETIC_SIZES.find(size => choice === `synthetic-${size}`) ?? null;
}

export async function digest(value: unknown) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(value)));
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');
}

export async function makeInvestigation(snapshot: Snapshot, graph: Graph, state: InvestigationState, stats: Stats, question: string, notes: string, runs: MethodRun[]): Promise<Investigation> {
  return { schema: 1, id: crypto.randomUUID(), createdAt: new Date().toISOString(), question, notes, state,
    source: { id: snapshot.dataset.id, hash: snapshot.hash, generator: snapshot.dataset.generator },
    observations: [...graph.nodes.keys()], measurements: stats,
    methods: await Promise.all(runs.map(async run => ({ id: run.id, version: run.version, parameters: run.parameters, summary: run.summary, resultHash: await digest(run) }))) };
}

export function aggregateMeasurements(stats: Stats) {
  const { centrality, ...rest } = stats;
  return { ...rest, centrality: histogram(centrality, value => String(value.value ?? 'Undefined')) };
}

// CSV cells can be executable in spreadsheet tools. Preserve literal values in
// JSON/GraphML, while treating formula-shaped CSV values as text.
export function csvCell(value: unknown) {
  const text = String(value ?? '');
  const safe = /^\s*[=+\-@]|^[\t\r\n]/.test(text) && typeof value !== 'number' ? "'" + text : text;
  return `"${safe.replaceAll('"', '""')}"`;
}
const xml = (value: unknown) => String(value ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]!);

export function scopedExports(snapshot: Snapshot, graph: Graph, stats: Stats, record: Investigation) {
  const synthetic = Boolean(sizeFor(snapshot.dataset.id));
  const aggregate = aggregateMeasurements(stats);
  const source = record.source;
  if (!synthetic) {
    const measurements = { source, measurements: aggregate };
    const csv = [['measurement', 'bucket', 'value'], ...Object.entries(aggregate).flatMap(([key, value]) => value && typeof value === 'object'
      ? Object.entries(value).map(([bucket, count]) => [key, bucket, count]) : [[key, '', value]])].map(row => row.map(csvCell).join(',')).join('\r\n');
    const methods = record.methods.filter(method => method.id !== 'similarity').map(method => ({ id: method.id, version: method.version, parameters: method.parameters, summary: method.summary }));
    return { csv, json: measurements, graphml: null, package: { format: 'question42-aggregate@1', source, createdAt: record.createdAt,
      filters: { ...record.state.filters, search: undefined, attributeValue: undefined }, cutoff: record.state.day || null,
      scope: record.state.scope.kind, visual: record.state.view, measurements: aggregate, methods } };
  }
  const nodes = [...graph.nodes.values()].map(({ observation, responses, incoming, outgoing }) => ({ observation, responses, inDegree: incoming.length, outDegree: outgoing.length }));
  const recorded = new Map(graph.edges.map(edge => [edge.source, edge]));
  const columns = ['id', 'datasetId', 'snapshotHash', 'createdAt', 'category', 'interrogative', 'responses', 'inDegree', 'outDegree', 'recordedTargetId', 'relationshipRecordedAt', ...ATTRIBUTES, 'question', 'answer'];
  const csv = [columns, ...nodes.map(({ observation: n, responses, inDegree, outDegree }) => [n.id, source.id, source.hash, n.createdAt, n.category, n.interrogative, responses, inDegree, outDegree,
    recorded.get(n.id)?.target, recorded.get(n.id)?.recordedAt,
    ...ATTRIBUTES.map(field => n.content?.question[field]), n.content?.question.question, n.content?.question.answer])].map(row => row.map(csvCell).join(',')).join('\r\n');
  const nodeValues = ['createdAt', 'category', 'interrogative', ...ATTRIBUTES, 'question', 'answer'];
  const graphml = `<?xml version="1.0" encoding="UTF-8"?>\n<graphml xmlns="http://graphml.graphdrawing.org/xmlns">\n${nodeValues.map(key => `<key id="${key}" for="node" attr.name="${key}" attr.type="string"/>`).join('\n')}
<key id="recordedAt" for="edge" attr.name="recordedAt" attr.type="string"/>
<key id="sourceId" for="graph" attr.name="sourceId" attr.type="string"/>
<key id="snapshotHash" for="graph" attr.name="snapshotHash" attr.type="string"/>
<graph id="Question42" edgedefault="directed"><data key="sourceId">${xml(source.id)}</data><data key="snapshotHash">${xml(source.hash)}</data>
${nodes.map(({ observation: n }) => {
    const q = n.content?.question;
    const fields = { ...q, createdAt: n.createdAt, category: n.category, interrogative: n.interrogative } as Record<string, unknown>;
    return `<node id="${xml(n.id)}">${nodeValues.map(key => fields[key] ? `<data key="${key}">${xml(fields[key])}</data>` : '').join('')}</node>`;
  }).join('\n')}
${graph.edges.map(edge => `<edge source="${xml(edge.source)}" target="${xml(edge.target)}">${edge.recordedAt ? `<data key="recordedAt">${xml(edge.recordedAt)}</data>` : ''}</edge>`).join('\n')}
</graph>\n</graphml>`;
  return { csv, graphml, json: { source, nodes, recordedEdges: graph.edges, measurements: stats },
    package: { format: 'question42-investigation@1', layout: { ...LAYOUT, seed: record.state.view.seed }, record, dataset: snapshot.dataset } };
}

function isObject(value: unknown): value is Record<string, unknown> { return value !== null && typeof value === 'object' && !Array.isArray(value); }
const validDay = (v: unknown) => typeof v === 'string' && (!v || /^\d{4}-\d{2}-\d{2}$/.test(v));
const strings = (value: unknown): value is string[] => Array.isArray(value) && value.every(id => typeof id === 'string' && id.length <= 90);

export function validInvestigation(value: unknown): value is Investigation {
  if (!isObject(value) || value.schema !== 1 || typeof value.id !== 'string' || typeof value.question !== 'string' || typeof value.notes !== 'string' ||
    typeof value.createdAt !== 'string' || !isObject(value.state) || !isObject(value.source) || !isObject(value.measurements) || !strings(value.observations)) return false;
  const state = value.state;
  if (!(state.choice === 'public' || SYNTHETIC_SIZES.some(size => state.choice === `synthetic-${size}`)) || state.choice !== value.source.id ||
    typeof value.source.hash !== 'string' || !/^[0-9a-f]{64}$/.test(value.source.hash) || !validDay(state.day) || !validDay(state.compareDay) ||
    !strings(state.selected) || !isObject(state.scope) || !isObject(state.filters) || !isObject(state.view)) return false;
  const scope = state.scope;
  if (!(scope.kind === 'all' || scope.kind === 'selected' || (scope.kind === 'connections' && strings(scope.ids)) ||
    (['component', 'immediate', 'extended'].includes(String(scope.kind)) && typeof scope.id === 'string'))) return false;
  const filters = state.filters;
  if (!Object.keys(EMPTY_FILTERS).every(key => typeof filters[key] === 'string') || !validDay(filters.from) || !validDay(filters.to) ||
    !['all', 'connected', 'isolated'].includes(String(filters.connectivity)) || !['missing', 'recorded', 'equals'].includes(String(filters.attributeMode)) ||
    !(filters.attribute === '' || ATTRIBUTES.includes(filters.attribute as never))) return false;
  if (!Number.isInteger(state.view.seed) || Number(state.view.seed) < 0 || Number(state.view.seed) > 4294967295 ||
    !COLOR_OPTIONS.includes(state.view.color as never) || !SIZE_OPTIONS.includes(state.view.size as never) ||
    typeof state.view.derived !== 'boolean' || typeof state.view.communities !== 'boolean') return false;
  if (typeof state.method !== 'string' || !Object.hasOwn(METHODS, state.method) || !isObject(state.parameters) || !Object.values(state.parameters).every(Number.isFinite)) return false;
  return Array.isArray(value.methods) && value.methods.length <= Object.keys(METHODS).length && value.methods.every(method => isObject(method) &&
    typeof method.id === 'string' && Object.hasOwn(METHODS, method.id) && typeof method.version === 'string' && typeof method.resultHash === 'string' &&
    /^[0-9a-f]{64}$/.test(method.resultHash) && isObject(method.parameters) && Object.values(method.parameters).every(Number.isFinite) && isObject(method.summary));
}

export async function readPackage(value: unknown): Promise<Investigation> {
  if (!isObject(value) || value.format !== 'question42-investigation@1' || !validInvestigation(value.record) || !isObject(value.dataset)) {
    throw new RangeError('Choose a Question42 synthetic investigation package. Public aggregate exports cannot reopen participant data.');
  }
  const size = sizeFor(value.record.source.id);
  if (!size) throw new RangeError('Only synthetic data can be imported.');
  const expected = makeSyntheticDataset(size);
  if (await snapshotHash(value.dataset as Dataset) !== value.record.source.hash || await snapshotHash(expected) !== value.record.source.hash) {
    throw new RangeError('The embedded dataset differs from its recorded hash or fixture version.');
  }
  return value.record;
}
