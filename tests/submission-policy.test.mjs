import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { INQUIRY_CONDITIONS } from '../lib/question42.ts';
const schema=await readFile(new URL('../db/schema.sql',import.meta.url),'utf8');
const question=(id,relatedTo=null,inquiryCondition='')=>({id,question:'Why?',answer:'',author:'Anonymous',category:'Philosophy',interrogative:'Why',relativeDirection:'',valueScore:'',actionValueRating:'',actionValueScore:'',relatedTo,inquiryCondition,createdAt:new Date().toISOString()});
test('Postgres admission retains questions, suppresses retries and limits source behavior without censoring wording',async()=>{
  const db=new PGlite();
  try {
    await db.exec(schema);
    const submit=async(key,request,row)=>(await db.query('SELECT * FROM submit_question($1,$2,$3::jsonb)',[key,request,JSON.stringify(row)])).rows[0];
    assert.deepEqual(await submit('source1','r1',question('q1')),{status:'ok',record_id:'q1'});
    assert.deepEqual(await submit('source1','r1',question('q_retry')),{status:'duplicate',record_id:'q1'});
    assert.equal((await submit('source2','r1',question('q2'))).status,'ok');
    assert.equal((await submit('source1','r2',question('q3','q1','Complex Question'))).status,'ok');
    assert.deepEqual((await db.query("SELECT question,related_to,inquiry_condition FROM questions WHERE id='q3'")).rows[0],{question:'Why?',related_to:'q1',inquiry_condition:'Complex Question'});
    assert.equal((await submit('source1','missing',question('q_missing','absent'))).status,'missing_reference');
    for(let i=3;i<=12;i++)assert.equal((await submit('source1','r'+i,question('extra'+i))).status,'ok');
    assert.equal((await submit('source1','r13',question('extra13'))).status,'rate_limited');
    assert.equal((await submit('source3','r1',question('q4'))).status,'ok');
    const reply={id:'p1',questionId:'q1',author:'Anonymous',body:'Response',relativeConnection:'',createdAt:new Date().toISOString()};
    assert.equal((await db.query('SELECT * FROM submit_response($1,$2,$3::jsonb)',['source2','reply1',JSON.stringify(reply)])).rows[0].status,'ok');
    assert.equal((await db.query('SELECT * FROM submit_response($1,$2,$3::jsonb)',['source2','reply1',JSON.stringify({...reply,id:'p2'})])).rows[0].status,'duplicate');
    assert.equal((await db.query('SELECT count(*)::int AS count FROM responses')).rows[0].count,1);
  } finally {await db.close()}
});

test('all manual assessments and independent submissions persist; both write types share the rolling global limit',async()=>{
  const db=new PGlite();
  try{
    await db.exec(schema);
    const store=async(kind,key,request,row)=>(await db.query(
      kind==='question'?'SELECT * FROM submit_question($1,$2,$3::jsonb)':'SELECT * FROM submit_response($1,$2,$3::jsonb)',
      [key,request,JSON.stringify(row)]
    )).rows[0];
    assert.equal((await store('question','case-source','main', {...question('original'),answer:'My original answer'})).status,'ok');
    for(const [index,condition] of INQUIRY_CONDITIONS.entries()) {
      assert.equal((await store('question','case-source',String(index),question('assessed'+index,'original',condition))).status,'ok');
    }
    assert.deepEqual((await db.query('SELECT related_to,inquiry_condition FROM questions WHERE id LIKE $1 ORDER BY id',['assessed%'])).rows,
      INQUIRY_CONDITIONS.map(condition=>({related_to:'original',inquiry_condition:condition})));
    assert.deepEqual((await db.query("SELECT answer,related_to FROM questions WHERE id='original'")).rows[0],{answer:'My original answer',related_to:null});
    const reply={id:'last-reply',questionId:'original',author:'Anonymous',body:'Response',relativeConnection:'Explicit context',createdAt:new Date().toISOString()};
    for(let i=4;i<239;i++){
      assert.equal((await store('question','source'+i,String(i),question('item'+i))).status,'ok');
    }
    assert.equal((await store('response','reply-source','last',reply)).status,'ok');
    assert.equal((await store('question','new-source','limited',question('limited'))).status,'rate_limited');
    assert.equal((await store('response','new-source','whatever',{...reply,id:'extra'})).status,'rate_limited');
    assert.equal((await store('response','reply-source','last',{...reply,id:'retry'})).status,'duplicate');
    assert.equal((await db.query('SELECT count(*)::int total FROM submission_receipts')).rows[0].total,240);
    await db.exec("UPDATE submission_receipts SET created_at=clock_timestamp()-interval '61 seconds'");
    assert.equal((await store('question','new-source','limited',question('now-admitted'))).status,'ok');
    assert.deepEqual((await db.query('SELECT question_id,relative_connection FROM responses')).rows,
      [{question_id:'original',relative_connection:'Explicit context'}]);
  }finally{await db.close()}
});
