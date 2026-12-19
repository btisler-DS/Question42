import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { makeReferenceFixture } from '../lib/observatory/fixture.ts';
import { EMPTY_COHORT, parseCohort, selectObservations, followUp, summarize } from '../lib/observatory/observations.ts';
import { fingerprint, getRelease, validateRaw, verifyAppendOnly } from '../lib/observatory/releases.ts';
import { categorySequence, measureAnalyticalGraph } from '../lib/observatory/relations.ts';
import { verifyCanonicalRef } from '../lib/observatory/publication-policy.ts';
import { projectApprovedObservations } from '../lib/observatory/raw-projection.ts';
import { parseQuestionSubmission, parseResponseSubmission } from '../lib/observatory/submission.ts';
import { questionPage } from '../lib/collection.ts';

test('collection parsers preserve original text and distinguish deliberately selected categories', () => {
  const original = '  Why Café?\r\nWhat about e\u0301?  ';
  assert.deepEqual(parseQuestionSubmission({ question: original, answer: '   ', author: '  Observer  ' }),
    { question: original, answer: '   ', author: '  Observer  ', category: '' });
  assert.equal(parseQuestionSubmission({ question: original, category: 'Personally' }).category, 'Personally');
  assert.equal(parseQuestionSubmission({ question: original }).author, 'Anonymous');
  assert.throws(() => parseQuestionSubmission({ question: original, relatedTo: 'Q1' }), /unsupported/);
  assert.throws(() => parseQuestionSubmission({ question: original, category: 'unrecorded' }), /listed/);
  assert.throws(() => parseQuestionSubmission({ question: ' \n\t ' }), /valid question/);
  assert.throws(() => parseResponseSubmission({ questionId: 'Q1', body: original, relativeConnection: 'other' }), /unsupported/);
  assert.throws(() => parseResponseSubmission({ body: original }), /questionId/);
  assert.throws(() => parseResponseSubmission({ questionId: 'Q1', body: '\uD800' }), /valid body/);
  assert.deepEqual(parseResponseSubmission({ questionId: 'Q1', body: original }), { questionId: 'Q1', body: original, author: 'Anonymous' });
});

test('pinned reference artifacts are exact and the fixture selection reproduces both study windows', async () => {
  const release = getRelease('reference-100-v1');
  const disk = JSON.parse(await readFile('public/observatory-reference/reference-100-v1-manifest.json', 'utf8'));
  assert.equal(fingerprint(release.raw), disk.sha256);
  assert.equal(await readFile('public/observatory-reference/reference-100-v1.json', 'utf8'), JSON.stringify(release.raw));
  const subset = selectObservations(release.raw, disk.study.selection);
  assert.equal(fingerprint(subset), disk.study.selectionSha256);
  assert.deepEqual(followUp(subset, disk.cutoff, 7), disk.study.expected);
  assert.deepEqual(followUp(subset, disk.cutoff, 1), disk.study.alternative);
  assert.deepEqual([subset.questions.length, subset.responses.length], [71, 238]);
  assert.ok(subset.questions.some(row => row.category === null));
  assert.throws(() => parseCohort(new URLSearchParams('from=2024-02-30')), /date range/);
  assert.equal(getRelease('public'), null);
  const overlay = categorySequence(subset, 150);
  assert.ok(overlay.edges.length > 0);
  assert.equal(fingerprint(subset), disk.study.selectionSha256);
});

test('analytical graph handles dense, cyclic, bridged, and disconnected structures', () => {
  const make = pairs => pairs.map(([from, to]) => ({ from, to }));
  assert.deepEqual(measureAnalyticalGraph(['A','B','C','Z'], make([['A','B'],['B','C'],['C','A'],['B','A']])),
    { nodes:4, links:3, components:[3,1], isolated:1, independentCycles:1, density:.5 });
  const ids = ['a','b','c','d','e','f'];
  const dense = ids.flatMap((node, index) => ids.slice(index + 1).map(peer => [node, peer]));
  assert.deepEqual(measureAnalyticalGraph(ids, make(dense)),
    { nodes:6, links:15, components:[6], isolated:0, independentCycles:10, density:1 });
  const bridge = make([['a','b'],['b','c'],['c','a'],['c','d'],['d','e'],['e','f'],['f','d']]);
  assert.deepEqual(measureAnalyticalGraph(ids, bridge).components, [6]);
  assert.equal(measureAnalyticalGraph(ids, bridge).independentCycles, 2);
  assert.deepEqual(measureAnalyticalGraph(ids, bridge.filter(edge => !(edge.from === 'c' && edge.to === 'd'))).components, [3,3]);
  assert.throws(() => measureAnalyticalGraph(ids, [ {from:'a',to:'other'} ]), /endpoint/);
  assert.equal(measureAnalyticalGraph(['alone'], []).density, null);
});

test('publication preserves previous observations and rejects mixed sources, extra fields or deleted rows', () => {
  const previous = { lineage: 'synthetic-test', version: 1, kind: 'synthetic', raw: makeReferenceFixture(100) };
  const trusted = fingerprint(previous.raw);
  const next = { ...previous, version: 2, raw: makeReferenceFixture(103) };
  assert.equal(verifyAppendOnly(previous,trusted,next).added.questions,3);
  assert.throws(() => verifyAppendOnly(previous, trusted, { ...next, kind:'isolated' }), /same dataset lineage/);
  const altered = structuredClone(next);
  altered.raw.questions[0].originalQuestion += ' ';
  assert.throws(() => verifyAppendOnly(previous,trusted,altered), /question changed/);
  const removed = structuredClone(next);
  removed.raw.responses = removed.raw.responses.slice(1);
  assert.throws(() => verifyAppendOnly(previous,trusted,removed), /response changed/);
  const extra = structuredClone(next.raw);
  extra.questions[0].clientKey = 'private';
  assert.throws(() => validateRaw(extra), /canonical schema/);
  assert.equal(fingerprint(previous.raw),trusted);
});

test('local Git policy allows an authorized append and rejects researchers and history rewrites', async () => {
  const folder = await mkdtemp(join(tmpdir(),'question42-canonical-'));
  const git = (...args) => execFileSync('git',['-C',folder,...args],{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
  git('init','-b','main'); git('config','user.name','Question42 Qualification'); git('config','user.email','test@question42.invalid');
  async function commit(version, amount) {
    await writeFile(join(folder,'publication.json'), JSON.stringify({ lineage:'fixture', kind:'synthetic', version, raw:makeReferenceFixture(amount) }));
    git('add','publication.json'); git('commit','-m',String(version));
    return git('rev-parse','HEAD');
  }
  const prior = await commit(1,100);
  git('switch','-c','candidate');
  const next = await commit(2,101);
  const candidate = { role:'release-operator',ref:'refs/heads/main',prior,next };
  const trusted = fingerprint(makeReferenceFixture(100));
  assert.throws(() => verifyCanonicalRef(folder,{...candidate,role:'researcher'},trusted),/Only the release operator/);
  assert.throws(() => verifyCanonicalRef(folder,{...candidate,prior:next,next:prior},trusted),/fast-forward/);
  assert.throws(() => verifyCanonicalRef(folder,{...candidate,next:'0'.repeat(40)},trusted),/cannot be created or removed/);
  assert.equal(verifyCanonicalRef(folder,candidate,trusted).added.questions,1);
  assert.equal(git('rev-parse','main'), prior);
});

test('isolated SQL retrieves the revised fixtures at all three scales with varied response counts', async () => {
  const db = new PGlite();
  try {
    await db.exec(await readFile('db/schema.sql','utf8'));
    const query = async (sql, args) => (await db.query(sql,args)).rows;
    for (const size of [100,1000,10000]) {
      await db.exec('TRUNCATE responses, questions');
      const raw = makeReferenceFixture(size);
      await db.query(`INSERT INTO questions(id,question,answer,author,category,created_at)
        SELECT q."questionId", q."originalQuestion", q."proposedSolution", q."displayName", COALESCE(q.category,''), q."submittedAt"
        FROM jsonb_to_recordset($1::jsonb) q("questionId" text, "originalQuestion" text, "proposedSolution" text, "displayName" text, category text, "submittedAt" text)`,[JSON.stringify(raw.questions)]);
      await db.query(`INSERT INTO responses(id,question_id,author,body,created_at)
        SELECT r."responseId", r."sourceQuestionId", r."displayName", r."responseText", r."submittedAt"
        FROM jsonb_to_recordset($1::jsonb) r("responseId" text, "sourceQuestionId" text, "displayName" text, "responseText" text, "submittedAt" text)`,[JSON.stringify(raw.responses)]);
      const p = await questionPage(query,{category:'Unrecorded',search:'',top:false,cursor:null});
      assert.ok(p.items.length > 0 && p.items.every(q=>q.category===''));
      const sample = p.items[0];
      assert.equal(sample.responseCount,raw.responses.filter(r=>r.sourceQuestionId===sample.id).length);
      assert.equal((await query('SELECT count(*)::int AS total FROM responses'))[0].total,raw.responses.length);
      assert.ok(new Set(raw.questions.slice(0,30).map(q => raw.responses.filter(r=>r.sourceQuestionId===q.questionId).length)).size > 4);
      assert.equal(summarize(getRelease(`reference-${size}-v1`).raw).questions,size);
      const approved = raw.questions.slice(0,3).map(row=>row.questionId);
      const approvedResponses = raw.responses.filter(row=>approved.includes(row.sourceQuestionId)).map(row=>row.responseId);
      const projection = await projectApprovedObservations(query,approved,approvedResponses);
      assert.deepEqual(projection.questions,raw.questions.slice(0,3));
      assert.deepEqual(projection.responses,raw.responses.filter(row=>approvedResponses.includes(row.responseId)));
      await assert.rejects(projectApprovedObservations(query,[],approvedResponses),/outside the approved set/);
    }
  } finally { await db.close(); }
});
