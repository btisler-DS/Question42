import { neon } from '@neondatabase/serverless';
import { createHmac } from 'node:crypto';
import type { Question, ResponseEntry } from './question42';

export class RequestError extends Error {
  constructor(message:string, readonly status:number, readonly retryAfter?:number) {super(message)}
}
function getSql() {
  const url=process.env.DATABASE_URL;
  if(!url) throw new RequestError('Shared question storage is not configured yet.',503);
  return neon(url);
}
export type NewQuestion=Omit<Question,'responses'>;
const questionCols = 'id, question, answer, author, category, interrogative, relative_direction AS "relativeDirection", value_score AS "valueScore", action_value_rating AS "actionValueRating", action_value_score AS "actionValueScore", related_to AS "relatedTo", inquiry_condition AS "inquiryCondition", created_at AS "createdAt"';
const replyCols = 'id, question_id AS "questionId", author, body, relative_connection AS "relativeConnection", created_at AS "createdAt"';
export async function listQuestions():Promise<Question[]> {
  const sql=getSql();
  const [qs,rs]=await sql.transaction([
    sql.query('SELECT '+questionCols+' FROM questions ORDER BY created_at DESC,id DESC LIMIT 500'),
    sql.query('SELECT '+replyCols+' FROM responses ORDER BY created_at DESC,id DESC LIMIT 5000'),
  ]);
  const grouped=new Map<string,ResponseEntry[]>();
  for(const r of rs as ResponseEntry[]){const list=grouped.get(r.questionId)||[];list.push(r);grouped.set(r.questionId,list)}
  return (qs as NewQuestion[]).map(q=>({...q,responses:grouped.get(q.id)||[]}));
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
  const values=await sql`SELECT status, record_id AS "recordId" FROM submit_question(${key}, ${request}, ${JSON.stringify(row)}::jsonb)`;
  checkStatus(values[0]?.status);
  const id=String(values[0].recordId);
  const result=await sql.query('SELECT '+questionCols+' FROM questions WHERE id=$1',[id]);
  const replies=await sql.query('SELECT '+replyCols+' FROM responses WHERE question_id=$1 ORDER BY created_at DESC',[id]);
  return {...(result[0] as NewQuestion),responses:replies as ResponseEntry[]};
}
export async function insertResponse(row:ResponseEntry,key:string,request:string):Promise<ResponseEntry>{
  const sql=getSql();
  const values=await sql`SELECT status, record_id AS "recordId" FROM submit_response(${key}, ${request}, ${JSON.stringify(row)}::jsonb)`;
  checkStatus(values[0]?.status);
  const result=await sql.query('SELECT '+replyCols+' FROM responses WHERE id=$1',[String(values[0].recordId)]);
  return result[0] as ResponseEntry;
}
function checkStatus(status:unknown) {
  if(status==='ok'||status==='duplicate')return;
  if(status==='rate_limited')throw new RequestError('Too many submissions. Please wait a minute; your text has been preserved.',429,60);
  if(status==='missing_reference')throw new RequestError('The referenced question no longer exists.',404);
  throw new RequestError('The submission could not be recorded.',503);
}
