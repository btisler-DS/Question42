# Question42

Reconstruction of Bruce Tisler’s 2002 question42 project. The shared question exchange supports questions, answers, responses, categories (including Philosophy), manual inquiry assessments and the recorded relationship field. Proposed links associated with any of the three recorded inquiry conditions are retained separately from graph edges. No automated semantic classification or post-submission review is implemented.

## Vercel deployment

This is a Next.js App Router project. Connect a dedicated Neon Postgres database through the Vercel Marketplace to set `DATABASE_URL`. Set `SUBMISSION_HASH_SECRET` to a random secret (32 bytes or more) as an encrypted environment variable. Pull these variables into an untracked `.env.local` using Vercel CLI, and run `npm run db:init` against the intended database. Do not reuse production credentials for unrelated environments. Redeploy after configuration. Without storage or submission-protection credentials, the API reports that it is not configured; it does not fabricate records.

## Submission protections

The initial configurable-in-source policy admits 12 accepted questions/replies per source per rolling minute and 240 globally. Source keys are HMACs of the Vercel-provided client IP and are not displayed or used for question classification. Receipt records are pruned after a day on subsequent submissions. Request IDs prevent retried submissions from creating duplicates; a distinct submission with identical wording is permitted. The database transaction lock protects concurrent writes. Rate limits are initial pilot settings; distributed abuse, upstream request floods, and false positives on shared networks still need monitoring and platform safeguards. Public submissions are visible to other visitors.

## Local checks

`npm install`, `npm test`, `npm run typecheck`, `npm run build`. Set up a dedicated test database and run `npm run db:init` before testing writes. The original ChatGPT Site shares neither code hosting nor storage with this deployment; no private submissions have been migrated.
