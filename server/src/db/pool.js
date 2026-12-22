// PostgreSQL connection pool.

import { Pool } from 'pg';

// Creates a pool from the given URL or DATABASE_URL.
export function createDatabasePool(connectionString = process.env.DATABASE_URL) {
  if (!connectionString) {
    throw new Error('DATABASE_URL is required to connect to PostgreSQL');
  }

  return new Pool({ connectionString });
}
