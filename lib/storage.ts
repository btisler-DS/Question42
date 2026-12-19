import { neon, neonConfig } from '@neondatabase/serverless';
import { createHmac } from 'node:crypto';
import type { Question, ResponseEntry } from './question42';
import { collectionStats, findQuestion, questionPage, replyColumns, responsePage } from './collection';

export class RequestError extends Error {
  constructor(message:string, readonly status:number, readonly retryAfter?:number) {super(message)}
}
function getSql() {
  const url=process.env.DATABASE_URL;
  if(!url) throw new RequestError('Shared question storage is not configured yet.',503);
  // The reserved preview hostname can only be reached through the loopback test relay.
  if(new URL(url).hostname==='db.observatory-preview.invalid') {
    const relay=process.env.Q42_TEST_SQL_ENDPOINT;
    if(!relay||!/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}\/sql$/.test(relay)) {
      throw new RequestError('Isolated question storage is not configured.',503);
    }
    neonConfig.fetchEndpoint=relay;
  }
  return neon(url);
}
type NewQuestion=Pick<Question,'id'|'question'|'answer'|'author'|'category'|'createdAt'>;
type NewResponse=Omit<ResponseEntry,'relativeConnection'>;
export function researchMode() {
  const mode = process.env.Q42_RESEARCH_MODE;
  return mode === 'public' || mode === 'collect' ? mode : 'previous';
}
export function readQuery() {
  const sql = getSql();
  return (text: string, params?: unknown[]) => sql.query(text, params);
}
export async function listQuestions(options: Parameters<typeof questionPage>[1], includeStats: boolean) {
  const query = readQuery();
  const publishedOnly = researchMode() !== 'previous';
  const [result, stats] = await Promise.all([questionPage(query, {...options,publishedOnly}), includeStats ? collectionStats(query,publishedOnly) : null]);
  return {questions: result.items, nextCursor: result.nextCursor, stats};
}
export function getQuestion(id: string) {
  return findQuestion(readQuery(), id, researchMode() !== 'previous');
}
export async function listResponses(id: string, cursor: Parameters<typeof responsePage>[2]) {
  const query = readQuery();
  const publishedOnly = researchMode() !== 'previous';
  const [match, result] = await Promise.all([
    findQuestion(query,id,publishedOnly),
    responsePage(query, id, cursor,publishedOnly),
  ]);
  if (!match) throw new RequestError('The referenced question no longer exists.', 404);
  return {responses: result.items, nextCursor: result.nextCursor};
}
export async function clientKey(request:Request) {
  const secret=process.env.SUBMISSION_HASH_SECRET;
  if(!secret) throw new RequestError('Submission protection is not configured yet.',503);
  // On Vercel the platform-provided x-vercel-forwarded-for header is the source
  // of the client IP; do not trust arbitrary application-supplied client IDs.
  const ip=process.env.VERCEL ? request.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim(): 'local';
  if(!ip) throw new RequestError('Unable to identify the submission source. Try again later.',503);
  return createHmac('sha256',secret).update(ip).digest('hex');
}
export function requestId(body:Record<string,unknown>):string {
  if(typeof body.requestId!=='string'||! /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.requestId))throw new RequestError('Invalid submission identifier.',400);
  return body.requestId;
}
export async function insertQuestion(row:NewQuestion,key:string,request:string):Promise<Question>{
  const sql=getSql();
  const admission = researchMode() === 'previous' ? 'submit_question' : 'q42_submit_public_question';
  const values=await sql.query(`SELECT status, record_id AS "recordId" FROM ${admission}($1, $2, $3::jsonb)`,[key,request,JSON.stringify({
    ...row, interrogative:'', relativeDirection:'', valueScore:'', actionValueRating:'', actionValueScore:'', inquiryCondition:'', relatedTo:null,
  })]);
  checkStatus(values[0]?.status);
  const result = await getQuestion(String(values[0].recordId));
  if (!result) throw new RequestError('The saved question could not be loaded.', 503);
  return result;
}
export async function insertResponse(row:NewResponse,key:string,request:string):Promise<ResponseEntry>{
  const sql=getSql();
  const admission = researchMode() === 'previous' ? 'submit_response' : 'q42_submit_public_response';
  const values=await sql.query(`SELECT status, record_id AS "recordId" FROM ${admission}($1, $2, $3::jsonb)`,[key,request,JSON.stringify({...row,relativeConnection:''})]);
  checkStatus(values[0]?.status);
  const result=await sql.query('SELECT '+replyColumns+' FROM responses WHERE id=$1',[String(values[0].recordId)]);
  if (!result.length) throw new RequestError('The saved response could not be loaded.',503);
  return result[0] as ResponseEntry;
}
function checkStatus(status:unknown) {
  if(status==='ok'||status==='duplicate')return;
  if(status==='rate_limited')throw new RequestError('Too many submissions. Please wait a minute; your text has been preserved.',429,60);
  if(status==='missing_reference')throw new RequestError('The referenced question no longer exists.',404);
  if(status==='research_inactive')throw new RequestError('Publication is being prepared. Please try submitting again shortly.',503);
  throw new RequestError('The submission could not be recorded.',503);
}
