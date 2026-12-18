import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { collectionStats, decodeCursor, findQuestion, questionPage, responsePage } from '../lib/collection.ts';
import { graphTarget } from '../lib/question42.ts';

const schema = await readFile(new URL('../db/schema.sql', import.meta.url), 'utf8');
const options = {category: '', search: '', top: false, cursor: null};

test('public collection pages across both old limits and preserves off-page relationships', async () => {
  const db = new PGlite();
  try {
    await db.exec(schema);
    await db.exec(`
      INSERT INTO questions(id,question,answer,author,category,interrogative,created_at)
      SELECT 'q'||lpad(i::text,4,'0'), 'Question '||i, CASE WHEN i=1 THEN 'oldest unique answer' ELSE '' END,
      'Tester', CASE WHEN i=1 THEN 'Philosophy' ELSE 'Life' END, 'Why',
      '2026-01-01T00:00:00.000Z' FROM generate_series(1,531) i;
      UPDATE questions SET related_to='q0001' WHERE id IN ('q0531','q0530');
      UPDATE questions SET inquiry_condition='Complex Question' WHERE id='q0530';
      INSERT INTO responses(id,question_id,author,body,relative_connection,created_at)
      SELECT 'r'||lpad(i::text,4,'0'),'q0001','Tester','Response '||i,'Recorded link',
      '2026-01-02T00:00:00.000Z' FROM generate_series(1,5031) i;
    `);
    const query = async (text, args) => (await db.query(text, args)).rows;
    const stats = await collectionStats(query);
    assert.deepEqual(stats, {questions:531,responses:5031,categories:{Life:530,Philosophy:1}});
    const first = await questionPage(query, options);
    assert.equal(first.items.length, 42);
    assert.equal(first.items[0].id, 'q0531');
    assert.equal(first.items[0].relatedQuestion, 'Question 1');
    assert.equal(graphTarget(first.items[0]), 'q0001');
    assert.equal(first.items[1].relatedTo, 'q0001');
    assert.equal(graphTarget(first.items[1]), null);
    assert.equal(first.items.some(item=>item.id==='q0001'), false);
    assert.equal((await findQuestion(query,'q0001')).answer,'oldest unique answer');
    assert.equal(await findQuestion(query,'missing'),null);
    const ids = [];
    let cursor = null;
    do {
      const page = await questionPage(query,{...options,cursor});
      ids.push(...page.items.map(item=>item.id));
      cursor = decodeCursor(page.nextCursor);
    } while (cursor);
    assert.equal(ids.length,531);
    assert.equal(new Set(ids).size,531);
    assert.equal(ids.at(-1),'q0001');
    const search = await questionPage(query,{...options,category:'Philosophy',search:'oldest unique answer'});
    assert.deepEqual(search.items.map(item=>item.id),['q0001']);
    const top = await questionPage(query,{...options,top:true});
    assert.equal(top.items.length,42);
    assert.equal(top.items[0].responseCount,5031);
    assert.equal(top.items[0].id,'q0001');
    assert.equal(top.nextCursor,null);
    const replies = [];
    do {
      const page = await responsePage(query,'q0001',cursor);
      assert.ok(page.items.every(item=>item.questionId==='q0001'));
      replies.push(...page.items.map(item=>item.id));
      cursor = decodeCursor(page.nextCursor);
    } while (cursor);
    assert.equal(replies.length,5031);
    assert.equal(new Set(replies).size,5031);
    assert.equal(replies.at(-1),'r0001');
    assert.throws(()=>decodeCursor('bogus!'),RangeError);

    await db.exec(schema);
    assert.deepEqual(await collectionStats(query),stats);
    const indexes = (await db.query("SELECT indexname FROM pg_indexes WHERE schemaname='public'")).rows.map(row=>row.indexname);
    for(const name of ['questions_page','questions_category_page','responses_question_page','receipts_client_time','receipts_time']){
      assert.ok(indexes.includes(name),name);
    }
    const constraints = (await db.query("SELECT conname FROM pg_constraint WHERE contype='f'")).rows.map(row=>row.conname);
    assert.ok(constraints.includes('questions_related_to_fkey'));
    assert.ok(constraints.includes('responses_question_id_fkey'));
    const functions = (await db.query("SELECT proname FROM pg_proc WHERE proname IN ('submit_question','submit_response')")).rows.map(row=>row.proname).sort();
    assert.deepEqual(functions,['submit_question','submit_response']);
  } finally { await db.close(); }
});
