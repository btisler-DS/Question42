import type { RawObservations } from './observations.ts';

export type AnalyticalLink = { from: string; to: string };

export function measureAnalyticalGraph(ids: string[], edges: AnalyticalLink[]) {
  const adjacent = new Map(ids.map(id => [id, new Set<string>()]));
  if (ids.length !== adjacent.size) throw new RangeError('Analytical node IDs must be unique.');
  let links = 0;
  for (const edge of edges) {
    const from = adjacent.get(edge.from), to = adjacent.get(edge.to);
    if (!from || !to || edge.from === edge.to) throw new RangeError('Invalid analytical graph endpoint.');
    if (from.has(edge.to)) continue;
    from.add(edge.to);
    to.add(edge.from);
    links++;
  }
  const visited = new Set<string>();
  const components: number[] = [];
  for (const id of ids) {
    if (visited.has(id)) continue;
    const group = [id];
    visited.add(id);
    for (let index = 0; index < group.length; index++) {
      for (const peer of adjacent.get(group[index])!) {
        if (!visited.has(peer)) { visited.add(peer); group.push(peer); }
      }
    }
    components.push(group.length);
  }
  return { nodes: ids.length, links, components: components.sort((a, b) => b - a),
    isolated: components.filter(size => size === 1).length, independentCycles: links - ids.length + components.length,
    density: ids.length > 1 ? 2 * links / (ids.length * (ids.length - 1)) : null };
}

// Connect each question to the next question of the same recorded category in a bounded sample.
// The result is a reproducible analytical overlay; only source-question IDs on responses are recorded links.
export function categorySequence(raw: RawObservations, limit: number) {
  const questions = raw.questions.slice(0, limit);
  const previous = new Map<string, string>(), edges: AnalyticalLink[] = [];
  for (const question of questions) {
    if (question.category === null) continue;
    const peer = previous.get(question.category);
    if (peer) edges.push({ from: peer, to: question.questionId });
    previous.set(question.category, question.questionId);
  }
  const stats = measureAnalyticalGraph(questions.map(row => row.questionId), edges);
  return { method: 'next-same-category@1', limit, edges, stats };
}
