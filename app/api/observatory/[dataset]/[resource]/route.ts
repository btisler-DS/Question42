import { fingerprint } from '../../../../../lib/observatory/releases';
import { getDataset, getPublicHead } from '../../../../../lib/observatory/data-source';
import { followUp, parseCohort, selectObservations, summarize } from '../../../../../lib/observatory/observations';
import { categorySequence } from '../../../../../lib/observatory/relations';

export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
const resources = new Set(['manifest', 'overview', 'questions', 'responses', 'export', 'relations', 'study']);

function streamedJson(value: unknown, extra: Record<string, string> = {}) {
  const body = JSON.stringify(value);
  const encoder = new TextEncoder();
  let offset = 0;
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (offset === body.length) { controller.close(); return; }
      let end = Math.min(offset + 32_768, body.length);
      const last = body.charCodeAt(end - 1);
      if (end < body.length && last >= 0xd800 && last <= 0xdbff) end--;
      controller.enqueue(encoder.encode(body.slice(offset, end)));
      offset = end;
    },
  });
  return new Response(stream, { headers: {...headers, 'Content-Type':'application/json; charset=utf-8', ...extra} });
}

export async function GET(request: Request, context: { params: Promise<{ dataset: string; resource: string }> }) {
  const { dataset, resource } = await context.params;
  if (!resources.has(resource)) return Response.json({ error: 'Unknown resource.' }, { status: 404, headers });
  try {
    const url = new URL(request.url);
    if (dataset === 'actual') {
      const head = await getPublicHead();
      if (!head) return Response.json({ error: 'Participant observations are not available in this environment.' }, { status: 404, headers });
      return new Response(null,{status:307,headers:{...headers,Location:`/api/observatory/${head}/${resource}${url.search}`}});
    }
    const release = await getDataset(dataset);
    if (!release) return Response.json({ error: 'This pinned release is unavailable.' }, { status: 404, headers });
    const params = url.searchParams;
    const selection = parseCohort(params);
    const raw = selectObservations(release.raw, selection);
    if (resource === 'manifest') return Response.json({ ...release.manifest, selection, selectionSha256: fingerprint(raw),
      selectionCounts: { questions: raw.questions.length, responses: raw.responses.length },
    }, { headers });
    if (resource === 'overview') return Response.json(summarize(raw), { headers });
    if (resource === 'export') return streamedJson(raw, {'Content-Disposition': `attachment; filename="${dataset}-observations.json"`});
    if (resource === 'study') {
      const days = Number(params.get('days') ?? 7);
      if (!Number.isInteger(days) || days < 1 || days > 90) throw new RangeError('Follow-up window must be 1 to 90 days.');
      return Response.json({ method:'fixed-follow-up@1', cutoff: release.manifest.cutoff, days, cohorts: followUp(raw, release.manifest.cutoff, days) }, { headers });
    }
    if (resource === 'relations') {
      const responses = new Map<string, number>();
      for (const row of raw.responses) responses.set(row.sourceQuestionId, (responses.get(row.sourceQuestionId) ?? 0) + 1);
      return Response.json({
        nodes: raw.questions.map(row => [row.questionId, row.submittedAt, responses.get(row.questionId) ?? 0]),
        recordedAssociations: raw.responses.length,
        analytical: categorySequence(raw, 150),
      }, { headers });
    }
    const id = params.get('questionId');
    const offset = Number(params.get('offset') ?? 0), limit = Number(params.get('limit') ?? 25);
    if (!Number.isSafeInteger(offset) || offset < 0 || !Number.isSafeInteger(limit) || limit < 1 || limit > 500 || (id && id.length > 90)) {
      throw new RangeError('Invalid page or question ID.');
    }
    const rows = resource === 'questions' ? raw.questions : id ? raw.responses.filter(row => row.sourceQuestionId === id) : raw.responses;
    if (id && resource === 'responses' && !raw.questions.some(row => row.questionId === id)) {
      return Response.json({ error: 'The source question is outside this selection.' }, { status: 404, headers });
    }
    return streamedJson({ items: rows.slice(offset, offset + limit), total: rows.length,
      nextOffset: offset + limit < rows.length ? offset + limit : null,
    });
  } catch (error) {
    return error instanceof RangeError ? Response.json({ error: error.message }, { status: 400, headers }) :
      Response.json({ error: 'The release could not be verified or opened.' }, { status: 503, headers });
  }
}
