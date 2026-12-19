import type { Connection, Dataset, Observation, TextFilters } from './dataset.ts';

export type Filters = TextFilters & {
  from: string; to: string; category: string; interrogative: string;
  minResponses: string; maxResponses: string; minDegree: string; maxDegree: string;
  connectivity: 'all' | 'connected' | 'isolated';
};
export const EMPTY_FILTERS: Filters = { from: '', to: '', category: '', interrogative: '', minResponses: '', maxResponses: '',
  minDegree: '', maxDegree: '', connectivity: 'all', search: '', attribute: '', attributeMode: 'recorded', attributeValue: '' };
export type GraphNode = { observation: Observation; responses: number; incoming: string[]; outgoing: string[]; degree: number };
export type Scope = { kind: 'all' } | { kind: 'selected' } | { kind: 'component' | 'immediate' | 'extended'; id: string } | { kind: 'connections'; ids: string[] };

export function indexGraph(observations: Observation[], edges: Connection[], cutoff: string | null = null) {
  const nodes = new Map<string, GraphNode>();
  for (const observation of observations) nodes.set(observation.id, { observation, responses: cutoff ? observation.responseTimes.filter(t => t && t <= cutoff).length : observation.responseTimes.length, incoming: [], outgoing: [], degree: 0 });
  const recorded = edges.filter(edge => edge.source !== edge.target && nodes.has(edge.source) && nodes.has(edge.target));
  for (const edge of recorded) {
    const source = nodes.get(edge.source)!;
    const target = nodes.get(edge.target)!;
    source.outgoing.push(edge.target);
    target.incoming.push(edge.source);
    source.degree++;
    target.degree++;
  }
  return { nodes, edges: recorded };
}
export type Graph = ReturnType<typeof indexGraph>;

export function history(dataset: Dataset, day: string) {
  const cutoff = day ? `${day}T23:59:59.999Z` : null;
  const observations = cutoff ? dataset.nodes.filter(node => node.createdAt && node.createdAt <= cutoff) : dataset.nodes;
  const connections = cutoff ? dataset.edges.filter(edge => edge.recordedAt && edge.recordedAt <= cutoff) : dataset.edges;
  return { graph: indexGraph(observations, connections, cutoff), cutoff, unavailable: {
    questions: dataset.nodes.filter(node => !node.createdAt).length,
    responses: dataset.nodes.reduce((n, node) => n + node.responseTimes.filter(t => !t).length, 0),
    relationships: dataset.edges.filter(edge => !edge.recordedAt).length,
  } };
}

export function neighbors(graph: Graph, id: string) {
  const n = graph.nodes.get(id);
  return n ? new Set([...n.incoming, ...n.outgoing]) : new Set<string>();
}

export function reachable(graph: Graph, root: string, depth = Infinity) {
  if (!graph.nodes.has(root)) return new Set<string>();
  const visited = new Set([root]);
  const queue: [string, number][] = [[root, 0]];
  for (let i = 0; i < queue.length; i++) {
    const [node, hops] = queue[i];
    if (hops === depth) continue;
    for (const neighbor of neighbors(graph, node)) if (!visited.has(neighbor)) {
      visited.add(neighbor);
      queue.push([neighbor, hops + 1]);
    }
  }
  return visited;
}

export function filterGraph(graph: Graph, filters: Filters, matches: Set<string> | null) {
  const inRange = (n: number, min: string, max: string) => (!min || n >= Number(min)) && (!max || n <= Number(max));
  const keep: string[] = [];
  for (const [id, { observation: node, degree, responses }] of graph.nodes) {
    const date = node.createdAt?.slice(0, 10);
    if ((filters.from && (!date || date < filters.from)) || (filters.to && (!date || date > filters.to))) continue;
    if (filters.category && (node.category ?? 'Unrecorded') !== filters.category) continue;
    if (filters.interrogative && (node.interrogative ?? 'Unrecorded') !== filters.interrogative) continue;
    if (!inRange(responses, filters.minResponses, filters.maxResponses) || !inRange(degree, filters.minDegree, filters.maxDegree)) continue;
    if ((filters.connectivity === 'isolated' && degree) || (filters.connectivity === 'connected' && !degree)) continue;
    if (!matches || matches.has(id)) keep.push(id);
  }
  return induced(graph, new Set(keep));
}

export function induced(graph: Graph, keep: Set<string>) {
  const subset = indexGraph(Array.from(keep, id => graph.nodes.get(id)?.observation).filter((n): n is Observation => Boolean(n)), graph.edges);
  for (const [id, node] of subset.nodes) node.responses = graph.nodes.get(id)!.responses;
  return subset;
}

export function scopeGraph(graph: Graph, scope: Scope, selected: string[]) {
  if (scope.kind === 'all') return graph;
  if (scope.kind === 'selected') return induced(graph, new Set(selected));
  if (scope.kind === 'connections') return induced(graph, new Set(scope.ids));
  return induced(graph, reachable(graph, scope.id, scope.kind === 'component' ? Infinity : scope.kind === 'immediate' ? 1 : 2));
}

export function directedPath(graph: Graph, from: string, to: string): string[] | null {
  if (!graph.nodes.has(from) || !graph.nodes.has(to)) return null;
  const queue = [from];
  const previous = new Map<string, string | null>([[from, null]]);
  for (let i = 0; i < queue.length; i++) {
    const here = queue[i];
    if (here === to) {
      const path = [];
      for (let id: string | null = here; id !== null; id = previous.get(id) ?? null) path.push(id);
      return path.reverse();
    }
    for (const next of graph.nodes.get(here)!.outgoing) if (!previous.has(next)) {
      previous.set(next, here);
      queue.push(next);
    }
  }
  return null;
}

export function components(graph: Graph) {
  const seen = new Set<string>();
  const groups: string[][] = [];
  for (const id of graph.nodes.keys()) if (!seen.has(id)) {
    const group = Array.from(reachable(graph, id));
    for (const member of group) seen.add(member);
    groups.push(group);
  }
  return groups.sort((a, b) => b.length - a.length || a[0].localeCompare(b[0]));
}

// In the recorded model each question has at most one outgoing edge. A chain's
// prefix adds one hop to every successor distance; a cycle contributes 1…k−1.
export function pathStatistics(graph: Graph) {
  const memo = new Map<string, { count: number; distance: number; max: number }>();
  for (const root of graph.nodes.keys()) {
    if (memo.has(root)) continue;
    const seen = new Map<string, number>();
    const path: string[] = [];
    let next: string | undefined = root;
    while (next && !memo.has(next) && !seen.has(next)) {
      seen.set(next, path.length);
      path.push(next);
      next = graph.nodes.get(next)?.outgoing[0];
    }
    if (next && seen.has(next)) {
      const cycle = path.splice(seen.get(next)!);
      const count = cycle.length - 1;
      const value = { count, distance: count * (count + 1) / 2, max: count };
      for (const id of cycle) memo.set(id, value);
    }
    for (let i = path.length - 1; i >= 0; i--) {
      const id = path[i];
      const successor = graph.nodes.get(id)?.outgoing[0];
      const target = successor ? memo.get(successor)! : null;
      memo.set(id, target ? { count: target.count + 1, distance: target.distance + target.count + 1, max: target.max + 1 } : { count: 0, distance: 0, max: 0 });
    }
  }
  let reachablePairs = 0, sum = 0, longest = 0;
  for (const row of memo.values()) { reachablePairs += row.count; sum += row.distance; longest = Math.max(longest, row.max); }
  return { reachablePairs, mean: reachablePairs ? sum / reachablePairs : null, longest: reachablePairs ? longest : null };
}

export function histogram<T>(items: Iterable<T>, key: (item: T) => string) {
  const counts = new Map<string, number>();
  for (const item of items) {
    const value = key(item);
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return Object.fromEntries(Array.from(counts.entries()).sort(([a], [b]) => a.localeCompare(b)));
}

export function measurements(graph: Graph) {
  const nodes = [...graph.nodes.values()];
  const groups = components(graph);
  return { questions: nodes.length, responses: nodes.reduce((n, row) => n + row.responses, 0), relationships: graph.edges.length,
    density: nodes.length > 1 ? graph.edges.length / (nodes.length * (nodes.length - 1)) : null,
    degree: histogram(nodes, row => String(row.degree)), components: groups.length, componentSizes: histogram(groups, group => String(group.length)),
    isolated: groups.filter(group => group.length === 1).length, paths: pathStatistics(graph),
    centrality: nodes.map(({ observation, incoming }) => ({ id: observation.id, value: nodes.length > 1 ? incoming.length / (nodes.length - 1) : null })),
    categories: histogram(nodes, row => row.observation.category ?? 'Unrecorded'),
    interrogatives: histogram(nodes, row => row.observation.interrogative ?? 'Unrecorded'),
    frequency: histogram(nodes, row => row.observation.createdAt?.slice(0, 10) ?? 'Unrecorded'),
  };
}

export function timelineDays(dataset: Dataset) {
  const times = new Set<string>();
  const add = (time: string | null) => { if (time) times.add(time.slice(0, 10)); };
  for (const node of dataset.nodes) { add(node.createdAt); node.responseTimes.forEach(add); }
  for (const edge of dataset.edges) add(edge.recordedAt);
  return [...times].sort();
}
