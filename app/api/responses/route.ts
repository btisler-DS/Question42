import { insertResponse, listResponses, clientKey, requestId, RequestError } from '../../../lib/storage';
import { decodeCursor } from '../../../lib/collection';
export const dynamic='force-dynamic';
export const runtime='nodejs';
function fail(error: unknown) {
  if(error instanceof RequestError)return Response.json({error:error.message},{status:error.status,headers:error.retryAfter?{'Retry-After':String(error.retryAfter)}:{}});
  console.error('Response storage operation failed.');
  return Response.json({error:'Could not access response storage.'},{status:503});
}
export async function GET(request: Request) {
  try {
    const {searchParams: params} = new URL(request.url);
    const id = params.get('questionId');
    if (!id || id.length > 90) throw new RequestError('Invalid question identifier.',400);
    const result = await listResponses(id, decodeCursor(params.get('cursor')));
    return Response.json(result,{headers:{'Cache-Control':'no-store'}});
  } catch (e) {
    return fail(e instanceof RangeError ? new RequestError('Invalid page cursor.',400) : e);
  }
}
export async function POST(request:Request){
  try{
    if(Number(request.headers.get('content-length')||0)>32000)throw new RequestError('Submission is too large.',413);
    const raw=await request.text();if(raw.length>32000)throw new RequestError('Submission is too large.',413);
    let p:Record<string,unknown>;try{p=JSON.parse(raw);if(!p||typeof p!=='object'||Array.isArray(p))throw Error()}catch{throw new RequestError('Invalid request.',400)}
    const v=(k:string,m:number)=>typeof p[k]==='string'&&(p[k] as string).trim().length<=m?(p[k] as string).trim():null;
    const questionId=v('questionId',90),body=v('body',4000),author=v('author',80),relativeConnection=v('relativeConnection',300);
    if(!questionId||!body||author===null||relativeConnection===null)throw new RequestError('Enter a response and valid details.',400);
    const row={id:crypto.randomUUID(),questionId,author:author||'Anonymous',body,relativeConnection,createdAt:new Date().toISOString()};
    const response=await insertResponse(row,await clientKey(request),requestId(p));
    return Response.json({response},{status:201});
  }catch(e){return fail(e)}
}
