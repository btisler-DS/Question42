import type { Dataset } from './dataset.ts';
import { histogram, measurements, neighbors, type Graph } from './graph.ts';

export type DerivedConnection = { source: string; target: string; weight: number };
export type MethodParameter = { name: string; label: string; min: number; max: number; step: number; initial: number };
type Context = { dataset: Dataset; graph: Graph; metrics: ReturnType<typeof measurements>; parameters: Record<string, number> };
type Output = { summary: Record<string, unknown>; communities?: Record<string, number>; derived?: DerivedConnection[] };
export type Method = { name: string; version: string; procedure: string; limitations: string; parameters: MethodParameter[]; run: (context: Context) => Output };

function communityLabels(graph: Graph, rounds: number) {
  const ids = [...graph.nodes.keys()].sort();
  const labels = new Map(ids.map((id, index) => [id, index]));
  const adjacent = new Map(ids.map(id => [id, neighbors(graph, id)]));
  let iterations = 0;
  for (; iterations < rounds; iterations++) {
    let changed = false;
    for (const id of ids) {
      const votes = new Map<number, number>();
      for (const peer of adjacent.get(id)!) {
        const label = labels.get(peer)!;
        votes.set(label, (votes.get(label) ?? 0) + 1);
      }
      const old = labels.get(id)!;
      let winner = old, score = votes.get(old) ?? 0;
      for (const [label, count] of votes) if (count > score || (count === score && label < winner)) { winner = label; score = count; }
      if (winner !== old) { labels.set(id, winner); changed = true; }
    }
    if (!changed) { iterations++; break; }
  }
  const sizes = Object.values(histogram(labels.values(), String));
  return { communities: Object.fromEntries(labels), summary: { iterations, communitySizes: histogram(sizes, String) } };
}

function similarity({ dataset, graph, parameters }: Context): Output {
  if (dataset.id === 'public') throw new RangeError('Text similarity is available only on synthetic datasets.');
  if (graph.nodes.size > 1000) throw new RangeError('Select at most 1,000 questions for the pairwise analysis. The full field remains available.');
  const documents = [...graph.nodes].map(([id, { observation }]) => ({ id, tokens: new Set(observation.content!.question.question.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []) }));
  const derived: DerivedConnection[] = [];
  for (let i = 0; i < documents.length; i++) for (let j = i + 1; j < documents.length; j++) {
    const a = documents[i], b = documents[j];
    let intersection = 0;
    for (const token of a.tokens) if (b.tokens.has(token)) intersection++;
    const union = a.tokens.size + b.tokens.size - intersection;
    const similarity = union ? intersection / union : 0;
    if (similarity >= parameters.threshold) derived.push({ source: a.id, target: b.id, weight: similarity });
  }
  return { derived, summary: { pairsCompared: documents.length * (documents.length - 1) / 2, qualifyingPairs: derived.length, threshold: parameters.threshold } };
}

export const METHODS = {
  topology: { name: 'Recorded network topology', version: '1.0.0', parameters: [],
    procedure: 'Measure the induced directed graph and its weak components, total degrees, reachable path lengths and in-degree centralities.',
    limitations: 'Coverage is limited to the selected and currently recorded edges. Shortest paths are counted only for reachable ordered pairs.',
    run: ({ metrics }) => { const { centrality, ...summary } = metrics; return { summary: { ...summary, centralityDistribution: histogram(centrality, row => String(row.value ?? 'Undefined')) } }; } },
  communities: { name: 'Label propagation', version: '1.0.0', parameters: [{ name: 'rounds', label: 'Maximum rounds', min: 1, max: 50, step: 1, initial: 20 }],
    procedure: 'Start each node with a unique label. Visit IDs in sorted order, adopting the most frequent undirected neighbor label; ties favor the lowest label.',
    limitations: 'Communities are a heuristic, depend on order and stopping rule, and may differ from semantic groups. Labels are a separate visualization layer.',
    run: ({ graph, parameters }) => communityLabels(graph, parameters.rounds) },
  distributions: { name: 'Empirical distributions', version: '1.0.0', parameters: [],
    procedure: 'Count questions by category, total degree and number of recorded responses.',
    limitations: 'Frequencies are descriptive for the selected observations. They carry no population inference.',
    run: ({ metrics, graph }) => ({ summary: { categories: metrics.categories, degree: metrics.degree, responsesPerQuestion: histogram(graph.nodes.values(), row => String(row.responses)) } }) },
  temporal: { name: 'Question submissions by day', version: '1.0.0', parameters: [],
    procedure: 'Group question submissions by UTC date and retain a separate Unrecorded bucket.',
    limitations: 'Counts use submission timestamps. Time bins do not infer historical edge dates or periods with no data collection.',
    run: ({ metrics }) => ({ summary: { dailyQuestionFrequency: metrics.frequency } }) },
  interrogatives: { name: 'Recorded interrogative distribution', version: '1.0.0', parameters: [],
    procedure: 'Count each recorded interrogative and keep Unrecorded as a distinct category.',
    limitations: 'The categories are participant-provided. No classification is performed.',
    run: ({ metrics }) => ({ summary: { recordedInterrogatives: metrics.interrogatives } }) },
  similarity: { name: 'Question-text token similarity', version: '1.0.0', parameters: [{ name: 'threshold', label: 'Minimum Jaccard similarity', min: 0.05, max: 1, step: 0.05, initial: 0.45 }],
    procedure: 'Lowercase and tokenize Unicode letters and digits in original questions. Compute set intersection divided by set union for each unordered pair.',
    limitations: 'Word overlap measures surface similarity only. It is qualified for synthetic text, with a declared 1,000-question pairwise limit.', run: similarity },
} satisfies Record<string, Method>;
export type MethodId = keyof typeof METHODS;

export function runMethod(id: MethodId, dataset: Dataset, graph: Graph, input: Record<string, number>, hash: string) {
  const method: Method = METHODS[id];
  const parameters = Object.fromEntries(method.parameters.map(parameter => {
    const value = input[parameter.name] ?? parameter.initial;
    if (!Number.isFinite(value) || value < parameter.min || value > parameter.max || (parameter.step === 1 && !Number.isInteger(value))) throw new RangeError(`Invalid parameter ${parameter.label}.`);
    return [parameter.name, value];
  }));
  const results = method.run({ dataset, graph, metrics: measurements(graph), parameters });
  return { id, name: method.name, version: method.version, dataset: dataset.id, hash, inputCount: graph.nodes.size,
    parameters, procedure: method.procedure, limitations: method.limitations, ...results };
}
export type MethodRun = ReturnType<typeof runMethod>;
