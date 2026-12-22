// Applies the SQL files in db/migrations once each, in filename order.

import 'dotenv/config';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createDatabasePool } from './pool.js';

const migrationDirectory = path.join(path.dirname(fileURLToPath(import.meta.url)), 'migrations');

// Runs every migration file not yet recorded in schema_migrations.
export async function runMigrations(pool, directory = migrationDirectory) {
  await pool.query(
    'CREATE TABLE IF NOT EXISTS public.schema_migrations (version text PRIMARY KEY)',
  );

  const applied = new Set(
    (await pool.query('SELECT version FROM public.schema_migrations')).rows.map((r) => r.version),
  );
  const files = (await readdir(directory)).filter((file) => file.endsWith('.sql')).sort();

  for (const file of files.filter((f) => !applied.has(f))) {
    const client = await pool.connect();

    try {
      await client.query('BEGIN');
      await client.query(await readFile(path.join(directory, file), 'utf8'));
      await client.query('INSERT INTO public.schema_migrations (version) VALUES ($1)', [file]);
      await client.query('COMMIT');
      console.log(`Applied migration ${file}`);
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const pool = createDatabasePool();

  try {
    await runMigrations(pool);
  } finally {
    await pool.end();
  }
}
