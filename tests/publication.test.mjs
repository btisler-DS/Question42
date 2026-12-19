import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { publicationHead, readActualRelease } from '../lib/observatory/actual-release.ts';
import { EMPTY_COHORT, selectObservations } from '../lib/observatory/observations.ts';
import { fingerprint, validateRaw } from '../lib/observatory/releases.ts';

const schema = await readFile(new URL('../db/schema.sql', import.meta.url), 'utf8');
const publication = await readFile(new URL('../db/research-publication.sql', import.meta.url), 'utf8');
const createdAt = '2024-02-01T08:00:00.123Z';

async function withDatabase(run) {
  const db = new PGlite();
  const query = async (sql, args) => (await db.query(sql,args)).rows;
  try {
    await db.exec(schema);
    await db.exec(publication);
    await db.query("INSERT INTO questions (id,question,author,category,created_at) VALUES ('old-q','Earlier test question','Test','Life',$1)",[createdAt]);
    await db.query("INSERT INTO responses (id,question_id,author,body,created_at) VALUES ('old-r','old-q','Test','Earlier test response',$1)",[createdAt]);
    const [baseline] = await query(`SELECT encode(sha256(convert_to(to_jsonb(q)::text,'UTF8')),'hex') AS question,
      encode(sha256(convert_to(to_jsonb(r)::text,'UTF8')),'hex') AS response FROM questions q JOIN responses r ON q.id = r.question_id`);
    const activate = () => query("SELECT q42_activate_publication('old-q','old-r',$1,$2)",[baseline.question,baseline.response]);
    await run({db, query, activate});
  } finally { await db.close(); }
}

function newQuestion(overrides = {}) {
  return { id:randomUUID(), question:'  What about original wording? e\u0301\r\n  ', answer:'  A proposed solution.\n', author:'Anonymous',
    category:'Personally', relatedTo:null, interrogative:'', relativeDirection:'', valueScore:'', actionValueRating:'',
    actionValueScore:'', inquiryCondition:'', createdAt, ...overrides };
}

test('publication baseline rejects unexpected or altered historical observations', async () => {
  await withDatabase(async ({query,activate}) => {
    assert.equal(await publicationHead(query),null);
    await query("INSERT INTO questions (id,question,author,category,created_at) VALUES ('unexpected','Another','Another','Life',$1)",[createdAt]);
    await assert.rejects(activate(),/differs from the verified test pair/);
    await query("DELETE FROM questions WHERE id = 'unexpected'");
    await query("UPDATE questions SET question = 'Changed' WHERE id = 'old-q'");
    await assert.rejects(activate(),/differs from the verified test pair/);
    assert.equal(await publicationHead(query),null);
  });
});

test('accepted contributions create immutable pinned releases, with the test pair kept outside', async () => {
  await withDatabase(async ({query,activate}) => {
    await activate();
    assert.equal(await publicationHead(query),'actual-v1-0');
    const origin = await readActualRelease(query,'actual-v1-0');
    assert.deepEqual(origin.raw,{questions:[],responses:[]});
    const q = newQuestion(), responseId = randomUUID();
    const admit = (kind,row,receipt) => query(`SELECT * FROM q42_submit_public_${kind}($1,$2,$3)`,['source-1',receipt,JSON.stringify(row)]);
    assert.equal((await admit('response',{id:responseId, questionId:'old-q', body:'Not admitted', author:'Anonymous', relativeConnection:'',createdAt},'old'))[0].status,'missing_reference');
    assert.equal((await admit('question',q,'first'))[0].status,'ok');
    assert.equal((await admit('question',newQuestion(),'first'))[0].status,'duplicate');
    const first = await readActualRelease(query,'actual-v1-1');
    assert.deepEqual(first.raw.questions,[{questionId:q.id,originalQuestion:q.question,proposedSolution:q.answer,
      displayName:q.author,category:'Personally',submittedAt:q.createdAt}]);
    const rawBody = '  An exact response. \r\n Second line.  ';
    assert.equal((await admit('response',{id:responseId,questionId:q.id,body:rawBody,author:'Nickname',relativeConnection:'',createdAt},'second'))[0].status,'ok');
    const second = await readActualRelease(query,'actual-v1-2');
    assert.deepEqual(second.raw.responses,[{responseId,sourceQuestionId:q.id,responseText:rawBody,displayName:'Nickname',submittedAt:createdAt}]);
    assert.equal((await admit('question',newQuestion(),'third'))[0].status,'ok');
    assert.equal(await publicationHead(query),'actual-v1-3');
    assert.equal((await readActualRelease(query,'actual-v1-4')),null);
    assert.equal(fingerprint((await readActualRelease(query,'actual-v1-2')).raw),second.manifest.sha256);
    assert.equal(fingerprint((await readActualRelease(query,'actual-v1-1')).raw),first.manifest.sha256);
    assert.equal((await readActualRelease(query,'actual-v1-0')).manifest.sha256,origin.manifest.sha256);
    assert.equal((await query("SELECT count(*)::int AS n FROM questions WHERE id = 'old-q'"))[0].n,1);
    assert.equal((await query("SELECT count(*)::int AS n FROM responses WHERE id = 'old-r'"))[0].n,1);
    await assert.rejects(query('SELECT * FROM submit_question($1,$2,$3)',['source-2','legacy',JSON.stringify(newQuestion())]),/public participation admission path/);
    await assert.rejects(query("UPDATE questions SET question = 'Rewrite' WHERE id = $1",[q.id]),/cannot be changed/);
    await assert.rejects(query("DELETE FROM responses WHERE id = $1",[responseId]),/cannot be changed/);
    await assert.rejects(query('TRUNCATE q42_publication_observations'),/append-only/);
    await assert.rejects(query("INSERT INTO q42_publication_observations SELECT ordinal + 7,kind,record_id,published.source_ordinal,payload,payload_sha,chain_sha,published_at FROM q42_publication_observations published LIMIT 1"),/accepted contribution trigger/);
    await assert.rejects(admit('question',newQuestion({id:'Q00001'}),'synthetic'),/identity is invalid/);
  });
});

test('isolated actual ledger validates and selects 100, 1,000 and 10,000 questions', async () => {
  await withDatabase(async ({db,query,activate}) => {
    await activate();
    await db.transaction(async tx => {
      await tx.query("SELECT set_config('question42.research_admission','public-v1',true)");
      await tx.query(`INSERT INTO questions(id,question,answer,author,category,created_at)
        SELECT '77770000-0000-4000-8000-' || lpad(n::text,12,'0'), 'Observation ' || n, '',
          'Scale fixture', CASE WHEN n % 2 = 0 THEN 'Personally' ELSE '' END, $1
        FROM generate_series(1,10000) n`,[createdAt]);
    });
    for (const size of [100,1000,10000]) {
      const release = await readActualRelease(query,`actual-v1-${size}`);
      validateRaw(release.raw);
      assert.equal(release.raw.questions.length,size);
      assert.equal(selectObservations(release.raw,{...EMPTY_COHORT,category:'Personally',from:'2024-02-01',through:'2024-02-01'}).questions.length,size/2);
    }
  });
});
