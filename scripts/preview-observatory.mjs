import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';

const repo = fileURLToPath(new URL('../', import.meta.url));
const secret = randomBytes(32).toString('hex');
const connection = `postgres://preview:${secret}@db.observatory-preview.invalid/question42_isolated`;
const db = new PGlite();
await db.exec(await readFile(resolve(repo, 'db/schema.sql'), 'utf8'));
await db.query(`INSERT INTO questions(id, question, answer, author, category, created_at, interrogative, relative_direction)
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`, [
  'isolated-example', 'How can we make it easier for our neighbors to share tools?',
  'I would start a sign-out sheet at the community center.', 'Isolated example', 'Life', '2024-02-01T08:00:00.000Z', 'How', 'Archived qualifier',
]);
await db.query(`INSERT INTO responses(id, question_id, author, body, created_at, relative_connection)
  VALUES ($1, $2, $3, $4, $5, $6)`, [
  'isolated-response', 'isolated-example', 'Example responder', 'Who could keep the list current?', '2024-02-01T18:00:00.000Z', 'Archived response connection',
]);
const actual = process.argv.includes('--actual');
if (actual) {
  await db.exec(await readFile(resolve(repo, 'db/research-publication.sql'), 'utf8'));
  const { rows:[baseline] } = await db.query(`SELECT encode(sha256(convert_to(to_jsonb(q)::text,'UTF8')),'hex') AS question,
    encode(sha256(convert_to(to_jsonb(r)::text,'UTF8')),'hex') AS response FROM questions q JOIN responses r ON q.id = r.question_id`);
  await db.query('SELECT q42_activate_publication($1,$2,$3,$4)', ['isolated-example','isolated-response',baseline.question,baseline.response]);
}

const relay = createServer(async (request, response) => {
  const header = request.headers['neon-connection-string'];
  let validConnection = false;
  if (typeof header === 'string') {
    try {
      const url = new URL(header);
      validConnection = url.hostname === 'db.observatory-preview.invalid' && url.username === 'preview'
        && url.password === secret && url.pathname === '/question42_isolated';
    } catch { /* Invalid connections are rejected below. */ }
  }
  if (request.method !== 'POST' || request.url !== '/sql' || !validConnection) {
    console.error('Isolated SQL relay rejected a request.');
    response.writeHead(404).end();
    return;
  }
  try {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const { query, params } = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    const result = await db.query(query, params, { rowMode: 'array' });
    const rows = result.rows.map(row => row.map(value => value === null ? null :
      typeof value === 'object' ? value instanceof Date ? value.toISOString() : JSON.stringify(value) : String(value)));
    response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ ...result, rows }));
  } catch (error) {
    console.error('Isolated SQL relay query failed.', error.code ?? error.name);
    response.writeHead(400, { 'Content-Type': 'application/json' }).end(JSON.stringify({ message: error.message, code: error.code }));
  }
});
relay.listen(0, '127.0.0.1');
await once(relay, 'listening');
const port = Number(process.env.Q42_PREVIEW_PORT ?? 8844);
const env = { ...process.env, DATABASE_URL: connection, SUBMISSION_HASH_SECRET: secret, NEXT_TELEMETRY_DISABLED: '1',
  Q42_RESEARCH_MODE: actual ? 'public' : '',
  Q42_TEST_SQL_ENDPOINT: `http://127.0.0.1:${relay.address().port}/sql`,
  NODE_OPTIONS: `--import=${new URL('./observatory-neon-preload.mjs', import.meta.url)}`,
};
delete env.VERCEL;
delete env.DATABASE_URL_UNPOOLED;
delete env.POSTGRES_URL;
delete env.POSTGRES_URL_NON_POOLING;
const mode = process.argv.includes('--built') ? 'start' : 'dev';
const args = [resolve(repo, 'node_modules/next/dist/bin/next'), mode, '-H', '127.0.0.1', '-p', String(port)];
if (mode === 'dev') args.push('--webpack');
console.log(`Question42 isolated preview | http://127.0.0.1:${port}/research-observatory`);
const child = spawn(process.execPath, args, { cwd: repo, env, stdio: 'inherit', windowsHide: true });
process.on('SIGTERM', () => child.kill());
process.on('SIGINT', () => child.kill());
const [exit] = await once(child, 'exit');
relay.close();
await db.close();
process.exitCode = exit ?? 0;
