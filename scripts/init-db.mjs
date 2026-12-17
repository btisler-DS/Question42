import { readFile } from 'node:fs/promises';
import { Pool } from '@neondatabase/serverless';
const url=process.env.DATABASE_URL;
if(!url) throw new Error('DATABASE_URL is required');
const pool=new Pool({connectionString:url});
try {
  await pool.query(await readFile(new URL('../db/schema.sql',import.meta.url),'utf8'));
  console.log('Question42 database schema initialized.');
} finally { await pool.end() }
