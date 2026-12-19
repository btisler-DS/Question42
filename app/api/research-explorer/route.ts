function retired() {
  return Response.json({
    error: 'The previous Explorer API has been retired.',
    observatory: '/research-observatory',
    referenceManifest: '/api/observatory/reference-100-v1/manifest',
  }, { status: 410, headers: { 'Cache-Control': 'no-store' } });
}

export { retired as GET, retired as POST };
