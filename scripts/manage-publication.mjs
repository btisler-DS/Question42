import { readFile } from 'node:fs/promises';
import { Pool, neon } from '@neondatabase/serverless';

const [command, file] = process.argv.slice(2);
const expected = file ? JSON.parse((await readFile(file,'utf8')).replace(/^\uFEFF/,'')) : null;
const connection = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
const pairSql = `SELECT (SELECT count(*)::int FROM questions) AS questions, (SELECT count(*)::int FROM responses) AS responses,
  (SELECT json_build_object('id', q.id, 'author', q.author, 'createdAt', q.created_at,
    'sha', encode(sha256(convert_to(to_jsonb(q)::text, 'UTF8')), 'hex')) FROM questions q WHERE q.id = $1) AS question,
  (SELECT json_build_object('id', r.id, 'source', r.question_id, 'author', r.author, 'createdAt', r.created_at,
    'sha', encode(sha256(convert_to(to_jsonb(r)::text, 'UTF8')), 'hex')) FROM responses r WHERE r.id = $2) AS response`;
const statusSql = `SELECT excluded_question_id AS "excludedQuestionId", excluded_response_id AS "excludedResponseId", activated_at AS "activatedAt",
  (SELECT count(*)::int FROM q42_publication_observations WHERE kind = 'question') AS "publishedQuestions",
  (SELECT count(*)::int FROM q42_publication_observations WHERE kind = 'response') AS "publishedResponses",
  EXISTS (SELECT 1 FROM questions WHERE id = excluded_question_id) AS "testQuestionRetained",
  EXISTS (SELECT 1 FROM responses WHERE id = excluded_response_id AND question_id = excluded_question_id) AS "testResponseRetained",
  EXISTS (SELECT 1 FROM q42_publication_observations WHERE record_id IN (excluded_question_id,excluded_response_id)) AS "testInRelease"
  FROM q42_publication_baseline`;

function verifyPair(row) {
  const { questions, responses, question, response } = row;
  if (questions !== 1 || responses !== 1 || !question || !response || response.source !== question.id ||
      question.author !== expected.displayName || response.author !== expected.displayName ||
      question.createdAt !== expected.questionTime || response.createdAt !== expected.responseTime) {
    console.error(JSON.stringify({ result:'baseline-mismatch', questions, responses, expectedQuestionFound:!!question, expectedResponseFound:!!response }));
    process.exitCode = 2;
    return null;
  }
  return { questionId:question.id, responseId:response.id, displayName:expected.displayName, questionTime:question.createdAt,
    responseTime:response.createdAt, questions, responses, sourceMatches:true, questionSha:question.sha,responseSha:response.sha };
}

try {
  if (!connection || !['inspect','install','activate','status'].includes(command) || (command !== 'status' && !expected)) {
    throw new Error('Publication operation or verified target is missing.');
  }
  const read = neon(connection);
  if (command === 'inspect' || command === 'status') {
    const [row] = command === 'inspect' ? await read.query(pairSql,[expected.questionId,expected.responseId]) : await read.query(statusSql);
    if (command === 'inspect') {
      const baseline = verifyPair(row);
      if (baseline) console.log(JSON.stringify(baseline));
    } else if (row?.testQuestionRetained && row.testResponseRetained && !row.testInRelease) console.log(JSON.stringify(row));
    else throw new Error('Publication has no verified exclusion baseline.');
  } else {
    const pool = new Pool({connectionString:connection, connectionTimeoutMillis:12000});
    try {
      if (command === 'install') {
        const [row] = await read.query(pairSql,[expected.questionId,expected.responseId]);
        if (!verifyPair(row)) throw new Error('Baseline changed.');
        await pool.query(await readFile(new URL('../db/research-publication.sql',import.meta.url),'utf8'));
        console.log(JSON.stringify({ installed:true, active:false, requiresVerifiedActivation:true }));
      } else {
        if (!/^[a-f0-9]{64}$/.test(expected.questionSha ?? '') || !/^[a-f0-9]{64}$/.test(expected.responseSha ?? '')) {
          throw new Error('Verified database fingerprints are required.');
        }
        const { rows } = await pool.query('SELECT q42_activate_publication($1,$2,$3,$4) AS "activatedAt"',
          [expected.questionId,expected.responseId,expected.questionSha,expected.responseSha]);
        console.log(JSON.stringify({ result:'activated', activatedAt:rows[0].activatedAt }));
      }
    } finally { await pool.end(); }
  }
} catch (error) {
  const message = typeof error?.message === 'string' && (error.message.startsWith('Question42') || error.message === 'Publication operation or verified target is missing.')
    ? error.message : 'Database operation did not complete. No credentials or contribution text were logged.';
  console.error(JSON.stringify({ result:'blocked', reason:message, code:error?.code ?? null }));
  process.exitCode ||= 1;
}
