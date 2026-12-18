import { neon } from '@neondatabase/serverless';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is required');
const sql = neon(url);
try {
  const tables = await sql`SELECT name, to_regclass('public.' || name) IS NOT NULL AS present
    FROM unnest(ARRAY['questions','responses','submission_receipts']) names(name)`;
  const indexes = await sql`SELECT indexname AS name FROM pg_indexes
    WHERE schemaname='public' AND tablename IN ('questions','responses','submission_receipts') ORDER BY 1`;
  const relationships = await sql`SELECT constraint_name AS name, update_rule, delete_rule
    FROM information_schema.referential_constraints
    WHERE constraint_schema='public' AND constraint_name IN ('questions_related_to_fkey','responses_question_id_fkey')
    ORDER BY 1`;
  const functions = await sql`SELECT p.proname AS name, pg_get_function_identity_arguments(p.oid) AS arguments
    FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
    WHERE n.nspname='public' AND p.proname IN ('submit_question','submit_response')
    AND p.proargtypes='25 25 3802'::oidvector ORDER BY 1`;
  const required = ['questions_page','questions_category_page','responses_question_page','receipts_client_time','receipts_time'];
  const ready = tables.every(row=>row.present) && required.every(name=>indexes.some(row=>row.name===name)) &&
    relationships.length === 2 && functions.length === 2;
  const counts = tables.every(row=>row.present) ? (await sql`SELECT
    (SELECT count(*)::int FROM questions) AS questions,
    (SELECT count(*)::int FROM responses) AS responses,
    (SELECT count(*)::int FROM submission_receipts) AS receipts`)[0] : null;
  console.log(JSON.stringify({ready,tables,indexes,relationships,functions,counts},null,2));
  if (process.argv.includes('--require-ready') && !ready) process.exitCode = 1;
} catch {
  console.error('Question42 database verification failed. Check access to the intended database.');
  process.exitCode = 1;
}
