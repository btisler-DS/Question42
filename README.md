# Question42

Reconstruction of Bruce Tisler’s 2002 question42 project. The shared question exchange supports questions, answers, responses, categories (including Philosophy), manual inquiry assessments and the recorded relationship field. Proposed links associated with any of the three recorded inquiry conditions are retained separately from graph edges. No automated semantic classification or post-submission review is implemented.

## Licenses

The Question42 application code is licensed under the GNU Affero General Public License v3.0 only (`AGPL-3.0-only`). See [LICENSE](LICENSE). The original Question42 research text and conceptual illustrations identified in [LICENSES.md](LICENSES.md) are licensed under Creative Commons Attribution 4.0 International (`CC-BY-4.0`). Participant submissions, display names, private data, and other Quantum Inquiry repositories are outside these grants. Third-party components retain their own licenses and notices.

The [public Question42 repository](https://github.com/btisler-DS/Question42) provides the application source. Git-connected Vercel builds link to the revision they were built from when `VERCEL_GIT_COMMIT_SHA` is available. When distributing a modified network deployment, provide access to that version’s corresponding source as required by Section 13 of the AGPL.

## Vercel deployment

This is a Next.js App Router project. The Vercel Neon integration supplies the server-only `DATABASE_URL`. Keep `SUBMISSION_HASH_SECRET` as a Vercel Production Secret with at least 32 random bytes. Use a separate database and a separate secret for any environment that accepts test submissions. Keep the production secret stable across deploys so retries and rolling limits are associated with the same source.

Use Node 22 and run `npm ci`. With the intended database configured for the current process, run `npm run db:init`, then `node --env-file-if-exists=.env.local scripts/verify-db.mjs --require-ready`. For the Vercel-linked production project, an authorized operator can use `vercel env run --environment production -- npm run db:init` and `vercel env run --environment production -- node scripts/verify-db.mjs --require-ready`. The initialization creates tables and indexes if missing, updates the submission functions, and inserts no data. The verifier reports metadata and row counts without credentials or submission text. Redeploy after configuration. Unavailable storage is reported as an error.

## Public collection and relationships

The complete collection uses stable next/previous pages. Category filters and search apply across the database, and **Top 42** ranks matching questions by their full response counts. Responses load in pages for the question being viewed. The related-question picker can search and page through the complete collection. The field draws approved explicit links when both endpoints are on the current page, and reports links whose targets are outside the view. Visitors can open a target from the question detail. The three specified, manually recorded assessments preserve the proposed link and withhold it from the graph.

## Submission protections

The initial configurable-in-source policy admits 12 accepted questions/replies per source per rolling minute and 240 globally. Source keys are HMACs of the Vercel-provided client IP and are not displayed or used for question classification. Receipt records are pruned after a day on subsequent submissions. Request IDs prevent retried submissions from creating duplicates; a distinct submission with identical wording is permitted. The database transaction lock protects concurrent writes. Rate limits are initial pilot settings; distributed abuse, upstream request floods, and false positives on shared networks still need monitoring and platform safeguards. Public submissions are visible to other visitors.

## Local checks

`npm ci`, `npm test`, `npm run typecheck`, `npm run build`. The SQL tests use a separate PGlite PostgreSQL database and exercise pagination, both rate limits, retries, and the stored assessments. Use a separate test database for browser and API writes. The original ChatGPT Site shares neither code hosting nor storage with this deployment.

## Rollback

Promote the prior production deployment in Vercel, or revert the release commit and redeploy if the prior deployment needs current environment variables. Keep the Neon database attached. The pagination migration is additive and the submission functions retain the prior signatures. Do not drop the tables or restore an older database merely to roll back the interface, since doing so can discard public submissions.
