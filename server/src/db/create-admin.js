// Script that creates the first admin account.

import 'dotenv/config';
import { hashPassword } from '../modules/auth/password.js';
import { createUser } from '../modules/user/user.model.js';
import { createDatabasePool } from './pool.js';

// Creates the first admin, since only an admin can create staff.
// Usage: ADMIN_EMAIL=you@campus.edu ADMIN_PASSWORD=... npm run admin:create
const email = process.env.ADMIN_EMAIL;
const password = process.env.ADMIN_PASSWORD;

if (!email || !password || password.length < 8) {
  throw new Error('Set ADMIN_EMAIL and an ADMIN_PASSWORD of at least 8 characters');
}

const pool = createDatabasePool();

try {
  const user = await createUser(pool, {
    email,
    passwordHash: await hashPassword(password),
    displayName: process.env.ADMIN_NAME ?? 'Administrator',
    role: 'admin',
  });
  console.log(`Created admin ${user.email}`);
} finally {
  await pool.end();
}
