import { cpus, platform } from 'node:os';
import { makeSyntheticDataset, snapshotHash, SYNTHETIC_SIZES } from '../lib/explorer/dataset.ts';
import { history, measurements } from '../lib/explorer/graph.ts';
import { forceLayout, LAYOUT } from '../lib/explorer/layout.ts';

const evidence = [];
for (const size of SYNTHETIC_SIZES) {
  const samples = [];
  for (let repetition = 0; repetition < 3; repetition++) {
    const start = performance.now();
    const dataset = makeSyntheticDataset(size);
    const hash = await snapshotHash(dataset);
    const snapshotDone = performance.now();
    const graph = history(dataset, '').graph;
    const stats = measurements(graph);
    const metricsDone = performance.now();
    const positions = forceLayout({ ids: dataset.nodes.map(n => n.id), links: dataset.edges.map(e => [e.source, e.target]), seed: LAYOUT.seed });
    if (positions.length !== size * 2 || !positions.every(Number.isFinite) || stats.questions !== size) throw new Error('Invalid or truncated benchmark result.');
    samples.push({ snapshotMs: +(snapshotDone - start).toFixed(1), measurementMs: +(metricsDone - snapshotDone).toFixed(1),
      layoutMs: +(performance.now() - metricsDone).toFixed(1), questionCount: stats.questions, responseCount: stats.responses,
      recordedEdges: stats.relationships, coordinatePairs: positions.length / 2, datasetBytes: Buffer.byteLength(JSON.stringify(dataset)), hash });
  }
  evidence.push({ size, samples });
}
console.log(JSON.stringify({ node: process.version, platform: platform(), cpu: cpus()[0]?.model, layout: LAYOUT, evidence }, null, 2));
