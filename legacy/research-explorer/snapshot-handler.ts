import { parseTextFilters, publicSnapshot } from '../../lib/explorer/public-data';
import { readQuery, RequestError } from '../../lib/storage';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
const headers = { 'Cache-Control': 'no-store' };

async function inspect(request?: Request) {
  try {
    let filters;
    if (request) {
      if (Number(request.headers.get('content-length') ?? 0) > 4096) throw new RangeError('Search is too large.');
      const raw = await request.text();
      if (raw.length > 4096) throw new RangeError('Search is too large.');
      filters = parseTextFilters(JSON.parse(raw));
    }
    return Response.json(await publicSnapshot(readQuery(), filters), { headers });
  } catch (error) {
    if (error instanceof RequestError) return Response.json({ error: error.message }, { status: error.status, headers });
    if (error instanceof RangeError || error instanceof SyntaxError) return Response.json({ error: 'Invalid research search.' }, { status: 400, headers });
    console.error('Question42 research snapshot could not be loaded.');
    return Response.json({ error: 'The public research snapshot is unavailable.' }, { status: 503, headers });
  }
}

export async function GET() { return inspect(); }
// A read-only search keeps entered terms out of request URLs.
export async function POST(request: Request) { return inspect(request); }
