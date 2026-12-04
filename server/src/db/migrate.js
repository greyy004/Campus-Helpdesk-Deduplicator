import 'dotenv/config';
import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createDatabasePool } from './pool.js';

const migrationDirectory = path.join(path.dirname(fileURLToPath(import.meta.url)), 'migrations');
const migrationFilePattern = /^\d{3}_[a-z0-9_]+\.sql$/;
const advisoryLockKeys = [1397046348, 1];

export async function runMigrations(pool, directory = migrationDirectory) {
  const client = await pool.connect();
  let lockAcquired = false;

  try {
    await client.query('SELECT pg_advisory_lock($1, $2)', advisoryLockKeys);
    lockAcquired = true;

    await client.query(`
      CREATE TABLE IF NOT EXISTS public.schema_migrations (
        version text PRIMARY KEY,
        checksum text NOT NULL,
        applied_at timestamptz NOT NULL DEFAULT now()
      )
    `);

    const files = (await readdir(directory))
      .filter((file) => file.endsWith('.sql'))
      .sort();
    const appliedVersions = await client.query(
      'SELECT version FROM public.schema_migrations',
    );
    const migrationFiles = new Set(files);

    for (const { version } of appliedVersions.rows) {
      if (!migrationFiles.has(version)) {
        throw new Error(`Applied migration file is missing: ${version}`);
      }
    }

    for (const file of files) {
      if (!migrationFilePattern.test(file)) {
        throw new Error(`Invalid migration filename: ${file}`);
      }

      const sql = await readFile(path.join(directory, file), 'utf8');
      const checksum = createHash('sha256').update(sql).digest('hex');
      const existing = await client.query(
        'SELECT checksum FROM public.schema_migrations WHERE version = $1',
        [file],
      );

      if (existing.rowCount > 0) {
        if (existing.rows[0].checksum !== checksum) {
          throw new Error(`Applied migration was changed: ${file}`);
        }

        continue;
      }

      await client.query('BEGIN');

      try {
        await client.query(sql);
        await client.query(
          'INSERT INTO public.schema_migrations (version, checksum) VALUES ($1, $2)',
          [file, checksum],
        );
        await client.query('COMMIT');
        console.log(`Applied migration ${file}`);
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      }
    }
  } finally {
    try {
      if (lockAcquired) {
        await client.query('SELECT pg_advisory_unlock($1, $2)', advisoryLockKeys);
      }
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
