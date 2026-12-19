import { getRelease, fingerprint } from '../../../../../lib/observatory/releases';
import { followUp, parseCohort, selectObservations, summarize } from '../../../../../lib/observatory/observations';
import { categorySequence } from '../../../../../lib/observatory/relations';

export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
const resources = new Set(['manifest', 'overview', 'questions', 'responses', 'export', 'relations', 'study']);

export async function GET(request: Request, context: { params: Promise<{ dataset: string; resource: string }> }) {
  const { dataset, resource } = await context.params;
  if (!resources.has(resource)) return Response.json({ error: 'Unknown resource.' }, { status: 404, headers });
  try {
    const release = getRelease(dataset);
    if (!release) return Response.json({ error: 'Only pinned synthetic releases are available in this Gateway.' }, { status: 404, headers });
    const params = new URL(request.url).searchParams;
    const selection = parseCohort(params);
    const raw = selectObservations(release.raw, selection);
    if (resource === 'manifest') return Response.json({ ...release.manifest, selection, selectionSha256: fingerprint(raw),
      selectionCounts: { questions: raw.questions.length, responses: raw.responses.length },
    }, { headers });
    if (resource === 'overview') return Response.json(summarize(raw), { headers });
    if (resource === 'export') return new Response(JSON.stringify(raw), { headers: {
      ...headers, 'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': `attachment; filename="${dataset}-observations.json"`,
    } });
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
    return Response.json({ items: rows.slice(offset, offset + limit), total: rows.length,
      nextOffset: offset + limit < rows.length ? offset + limit : null,
    }, { headers });
  } catch (error) {
    return error instanceof RangeError ? Response.json({ error: error.message }, { status: 400, headers }) :
      Response.json({ error: 'The release could not be verified or opened.' }, { status: 503, headers });
  }
}
