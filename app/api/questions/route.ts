import { CATEGORIES } from '../../../lib/question42';
import { parseQuestionSubmission, UNRECORDED_CATEGORY } from '../../../lib/observatory/submission';
import { listQuestions, getQuestion, insertQuestion, clientKey, requestId, RequestError } from '../../../lib/storage';
import { decodeCursor } from '../../../lib/collection';
import { exchangeQuestion } from '../../../lib/exchange-presentation';
export const dynamic='force-dynamic';
export const runtime='nodejs';
const fail=(error:unknown)=>{if(error instanceof RequestError)return Response.json({error:error.message},{status:error.status,headers:error.retryAfter?{'Retry-After':String(error.retryAfter)}:{}});console.error('Question storage operation failed.');return Response.json({error:'Could not access question storage.'},{status:503})};
export async function GET(request: Request) {
  try {
    const {searchParams: params} = new URL(request.url);
    const headers = {'Cache-Control':'no-store'};
    const id = params.get('id');
    if (id !== null) {
      if (!id || id.length > 90) throw new RequestError('Invalid question identifier.',400);
      const question = await getQuestion(id);
      if (!question) throw new RequestError('The referenced question no longer exists.',404);
      return Response.json({question:exchangeQuestion(question)},{headers});
    }
    const category = params.get('category') || '';
    const search = (params.get('search') || '').trim();
    const view = params.get('view') || 'recent';
    if (category && category !== UNRECORDED_CATEGORY && !CATEGORIES.includes(category as typeof CATEGORIES[number])) throw new RequestError('Invalid category.',400);
    if (search.length > 200 || (view !== 'recent' && view !== 'top')) throw new RequestError('Invalid collection options.',400);
    const cursor = decodeCursor(params.get('cursor'));
    if (view === 'top' && cursor) throw new RequestError('Top 42 is a single view.',400);
    const result = await listQuestions({category,search,top:view === 'top',cursor},params.get('stats') !== '0');
    return Response.json({...result,questions:result.questions.map(exchangeQuestion)},{headers});
  } catch (e) {
    return fail(e instanceof RangeError ? new RequestError('Invalid page cursor.',400) : e);
  }
}
export async function POST(request:Request){
  try{
    const contentLength=Number(request.headers.get('content-length')||0);
    if(contentLength>32000)throw new RequestError('Submission is too large.',413);
    const raw=await request.text();if(raw.length>32000)throw new RequestError('Submission is too large.',413);
    let p:Record<string,unknown>;try{p=JSON.parse(raw);if(!p||typeof p!=='object'||Array.isArray(p))throw Error()}catch{throw new RequestError('Invalid request.',400)}
    const row={id:crypto.randomUUID(),...parseQuestionSubmission(p),createdAt:new Date().toISOString()};
    const saved=await insertQuestion(row,await clientKey(request),requestId(p));
    return Response.json({question:exchangeQuestion(saved)},{status:201});
  }catch(e){return fail(e instanceof RangeError ? new RequestError(e.message,400) : e)}
}
