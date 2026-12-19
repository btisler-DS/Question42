import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { canonicalTime, makeSyntheticDataset, matchesSynthetic, snapshotHash } from '../lib/explorer/dataset.ts';
import { EMPTY_FILTERS, directedPath, filterGraph, history, indexGraph, measurements, neighbors, scopeGraph, timelineDays } from '../lib/explorer/graph.ts';
import { DEFAULT_VIEW, makeInvestigation, readPackage, scopedExports, digest } from '../lib/explorer/investigations.ts';
import { forceLayout } from '../lib/explorer/layout.ts';
import { METHODS, runMethod } from '../lib/explorer/methods.ts';
import { publicSnapshot, parseTextFilters } from '../lib/explorer/public-data.ts';
import { COMPARE, EARLIER_DAY, GROUP, LATER_DAY, OTHER_SUBJECT, createReferencePackage } from '../lib/explorer/guided-investigation.ts';

const fixture = makeSyntheticDataset(100);
const current = history(fixture, '').graph;

test('guided investigation claims and reference package reproduce from the stock fixture', async () => {
  const source = await createReferencePackage();
  const record = await readPackage(source);
  assert.equal(source.dataset.id, 'synthetic-100');
  assert.equal(source.dataset.nodes.length, 100);
  assert.equal(measurements(current).isolated, 18);
  const group = scopeGraph(current, record.state.scope, record.state.selected);
  assert.deepEqual(record.observations, [...group.nodes.keys()]);
  assert.deepEqual(record.measurements, measurements(group));
  assert.equal(Object.keys(record.measurements.categories).length, 8);
  assert.ok(group.nodes.has(COMPARE));
  assert.deepEqual([EARLIER_DAY, LATER_DAY, ''].map(day => {
    const graph = scopeGraph(history(fixture, day).graph, record.state.scope, []);
    const { questions, responses, relationships } = measurements(graph);
    return [questions, responses, relationships];
  }), [[2, 0, 1], [7, 3, 6], [8, 8, 7]]);
  assert.deepEqual(record.methods.map(method => method.id), ['communities', 'similarity']);
  for (const method of record.methods) {
    assert.equal(await digest(runMethod(method.id, fixture, group, method.parameters, record.source.hash)), method.resultHash);
  }
  for (const [threshold, expected] of [[0.25, 11], [0.45, 4]]) {
    assert.equal(runMethod('similarity', fixture, group, { threshold }, record.source.hash).derived.length, expected);
  }
  const pair = scopeGraph(current, { kind: 'selected' }, [GROUP, OTHER_SUBJECT]);
  assert.equal(pair.edges.length, 0);
  assert.deepEqual(runMethod('similarity', fixture, pair, { threshold: 0.45 }, record.source.hash).derived, [
    { source: GROUP, target: OTHER_SUBJECT, weight: 0.5 },
  ]);
});

test('synthetic datasets keep all records, isolated nodes, all interrogatives and repeatable IDs', async () => {
  for (const size of [100, 1000, 10000]) {
    const dataset = makeSyntheticDataset(size);
    assert.equal(dataset.nodes.length, size);
    assert.equal(new Set(dataset.nodes.map(row => row.id)).size, size);
    assert.equal(dataset.nodes.flatMap(row => row.content.responses).length, size);
    assert.equal(new Set(dataset.nodes.map(row => row.interrogative)).size, 7);
    assert.ok(dataset.nodes.some(row => row.recordedAttributes.length < 5));
  }
  assert.equal(await snapshotHash(fixture), await snapshotHash(makeSyntheticDataset(100)));
  assert.ok(measurements(current).isolated > 0);
  const categoryById = new Map(fixture.nodes.map(node => [node.id, node.category]));
  assert.ok(fixture.edges.some(edge => categoryById.get(edge.source) !== categoryById.get(edge.target)));
});

test('network measurements equal independent breadth-first paths, weak groups and frequency counts', () => {
  const ids = fixture.nodes.map(row => row.id);
  const edges = fixture.edges.map(row => [row.source, row.target]);
  const shortest = [];
  const componentSets = new Set();
  for (const source of ids) {
    const directed = new Map([[source, 0]]);
    const queue = [source];
    while (queue.length) {
      const id = queue.shift();
      for (const [, target] of edges.filter(([from]) => from === id)) if (!directed.has(target)) {
        directed.set(target, directed.get(id) + 1);
        queue.push(target);
      }
    }
    shortest.push(...[...directed.values()].filter(distance => distance));
    const weak = new Set([source]);
    let before;
    do {
      before = weak.size;
      for (const [from, to] of edges) if (weak.has(from) || weak.has(to)) { weak.add(from); weak.add(to); }
    } while (before !== weak.size);
    componentSets.add([...weak].sort().join(','));
  }
  const stats = measurements(current);
  assert.equal(stats.paths.reachablePairs, shortest.length);
  assert.equal(stats.paths.mean, shortest.reduce((a, b) => a + b, 0) / shortest.length);
  assert.equal(stats.paths.longest, Math.max(...shortest));
  assert.equal(stats.components, componentSets.size);
  assert.equal(stats.isolated, ids.filter(id => edges.every(edge => !edge.includes(id))).length);
  assert.equal(stats.density, edges.length / (ids.length * (ids.length - 1)));
  assert.equal(Object.values(stats.categories).reduce((a, b) => a + b, 0), ids.length);
  for (const { id, value } of stats.centrality) assert.equal(value, edges.filter(([, to]) => id === to).length / (ids.length - 1));
  assert.deepEqual(directedPath(current, 'S00004', 'S00001'), ['S00004', 'S00002', 'S00001']);
  assert.equal(directedPath(current, 'S00001', 'S00004'), null);
  assert.deepEqual([...neighbors(current, 'S00002')].sort(), ['S00001', 'S00004', 'S00005']);
});

test('functional path calculations handle cycles, a prefix and disconnected questions', () => {
  const observations = fixture.nodes.slice(0, 5);
  const [a, b, c, d] = observations.map(node => node.id);
  const edges = [[a, b], [b, c], [c, a], [d, a]].map(([source, target]) => ({ source, target, recordedAt: null }));
  assert.deepEqual(measurements(indexGraph(observations, edges)).paths, { reachablePairs: 9, mean: 15 / 9, longest: 3 });
  assert.deepEqual(measurements(indexGraph([], [])).paths, { reachablePairs: 0, mean: null, longest: null });
});

test('combined filters, missing attributes, selected roots and time cuts preserve observed direction', () => {
  const exact = { ...EMPTY_FILTERS, from: '2024-01-01', to: '2024-01-02', category: 'Business', connectivity: 'connected', minResponses: '2', search: 'garden' };
  const search = new Set(fixture.nodes.filter(n => matchesSynthetic(n, exact)).map(n => n.id));
  const subset = filterGraph(current, exact, search);
  assert.deepEqual([...subset.nodes.keys()], ['S00002']);
  const missing = { ...EMPTY_FILTERS, attribute: 'relativeDirection', attributeMode: 'missing' };
  assert.equal(fixture.nodes.filter(n => matchesSynthetic(n, missing)).length, 25);
  const target = scopeGraph(current, { kind: 'immediate', id: 'S00002' }, []);
  assert.equal(target.nodes.size, 4);
  assert.equal(target.edges.length, 3);
  const unknownEdge = { source: 'S00009', target: 'S00001', recordedAt: null };
  const dataset = { ...fixture, edges: [...fixture.edges, unknownEdge] };
  const past = history(dataset, '2024-01-01');
  assert.equal(past.graph.nodes.size, 6);
  assert.equal(measurements(past.graph).responses, 0);
  assert.ok(past.graph.edges.every(edge => edge.recordedAt <= past.cutoff));
  assert.ok(past.graph.edges.length < current.edges.length);
  assert.equal(past.unavailable.relationships, 1);
  assert.ok(history(dataset, '').graph.edges.some(edge => edge.source === unknownEdge.source));
  assert.equal(canonicalTime('2024-01-01'), null);
  assert.equal(canonicalTime('2024-02-31T09:00:00Z'), null);
  assert.equal(canonicalTime('2024-01-01T03:00:00+02:00'), '2024-01-01T01:00:00.000Z');
  assert.equal(timelineDays(dataset)[0], '2024-01-01');
});

test('read-only public snapshot distinguishes timestamps and assessments without bulk participant content', async () => {
  const db = new PGlite();
  try {
    await db.exec(await readFile(new URL('../db/schema.sql', import.meta.url), 'utf8'));
    await db.exec(`INSERT INTO questions (id, question, author, category, created_at, relative_direction)
      VALUES ('A', 'alpha private-to-export', 'Sample A', 'Art', '2024-01-01T00:00:00Z', 'local');
      INSERT INTO questions (id, question, author, category, created_at, related_to, inquiry_condition)
      VALUES ('B', 'beta original', 'Sample B', 'Life', '2024-01-02T00:00:00Z', 'A', 'Invalid Erotetic Inference'),
             ('C', 'gamma', 'Sample C', 'Trust', 'unknown', 'A', '');
      INSERT INTO responses (id, question_id, author, body, created_at) VALUES ('R', 'A', 'Sample R', 'reply body', '2024-01-03T00:00:00Z');`);
    const query = async (sql, params) => (await db.query(sql, params)).rows;
    const all = await publicSnapshot(query);
    const search = await publicSnapshot(query, parseTextFilters({ search: 'alpha', attribute: 'relativeDirection', attributeMode: 'equals', attributeValue: 'local' }));
    assert.deepEqual(search.matchIds, ['A']);
    assert.equal(all.hash, search.hash);
    assert.equal(all.hash, await snapshotHash(all.dataset));
    assert.deepEqual(all.dataset.edges, [{ source: 'C', target: 'A', recordedAt: null }]);
    assert.equal(all.dataset.nodes[2].createdAt, null);
    assert.equal(all.dataset.nodes[0].responseTimes[0], '2024-01-03T00:00:00.000Z');
    assert.doesNotMatch(JSON.stringify(all), /private-to-export|Sample A|beta original|reply body|"attribute_value"/);
    assert.equal((await db.query('SELECT count(*)::int AS n FROM questions')).rows[0].n, 3);
  } finally { await db.close(); }
});

test('analytical layers are deterministic and preserve observations; saved packages reproduce results', async () => {
  const snapshot = { dataset: fixture, hash: await snapshotHash(fixture) };
  const topology = runMethod('topology', fixture, current, {}, snapshot.hash);
  assert.equal(topology.summary.relationships, fixture.edges.length);
  const community = runMethod('communities', fixture, current, { rounds: 8 }, snapshot.hash);
  assert.equal(Object.keys(community.communities).length, 100);
  assert.deepEqual(community, runMethod('communities', fixture, current, { rounds: 8 }, snapshot.hash));
  const run = runMethod('similarity', fixture, current, { threshold: 0.5 }, snapshot.hash);
  assert.ok(run.derived.length > 0);
  const pair = run.derived[0];
  const words = id => new Set(current.nodes.get(id).observation.content.question.question.toLowerCase().match(/[\p{L}\p{N}]+/gu));
  const a = words(pair.source), b = words(pair.target);
  assert.equal(pair.weight, [...a].filter(word => b.has(word)).length / new Set([...a, ...b]).size);
  assert.equal(current.edges.length, fixture.edges.length);
  assert.throws(() => runMethod('similarity', { ...fixture, id: 'public' }, current, {}, snapshot.hash), /only on synthetic/);
  assert.ok(Object.keys(METHODS).every(key => runMethod(key, fixture, current, {}, snapshot.hash).version === '1.0.0'));
  const state = { choice: fixture.id, filters: EMPTY_FILTERS, day: '', compareDay: '', selected: [], scope: { kind: 'all' }, view: DEFAULT_VIEW, method: run.id, parameters: run.parameters };
  const record = await makeInvestigation(snapshot, current, state, measurements(current), 'Is lexical overlap common?', 'Synthetic trial.', [run, community]);
  const exports = scopedExports(snapshot, current, measurements(current), record);
  assert.match(exports.graphml, /<edge source="S00002" target="S00001">/);
  assert.match(exports.csv, /"S00002"/);
  assert.equal(exports.json.nodes[1].observation.id, 'S00002');
  const restored = await readPackage(JSON.parse(JSON.stringify(exports.package)));
  assert.equal(restored.methods.length, 2);
  for (const method of restored.methods) assert.equal(method.resultHash, await digest(runMethod(method.id, makeSyntheticDataset(100), current, method.parameters, snapshot.hash)));
  const tampered = structuredClone(exports.package);
  tampered.dataset.nodes[0].category = 'Altered';
  await assert.rejects(readPackage(tampered), /differs/);
  const publicRecord = { ...record, source: { ...record.source, id: 'public' }, state: { ...state, choice: 'public', filters: { ...EMPTY_FILTERS, search: 'Private note' } }, methods: [] };
  const aggregate = scopedExports({ ...snapshot, dataset: { ...fixture, id: 'public' } }, current, measurements(current), publicRecord);
  assert.equal(aggregate.graphml, null);
  assert.doesNotMatch(JSON.stringify(aggregate), /S00002|Synthetic contributor|Private note|Synthetic trial/);
});

test('seeded force positions are repeatable and change with the layout seed', () => {
  const inputs = { ids: fixture.nodes.map(n => n.id), links: fixture.edges.map(e => [e.source, e.target]), seed: 42 };
  const first = forceLayout(inputs);
  assert.equal(first.length, 200);
  assert.ok(first.every(Number.isFinite));
  assert.deepEqual(first, forceLayout(inputs));
  assert.notDeepEqual(first, forceLayout({ ...inputs, seed: 83 }));
});
