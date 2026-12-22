// Unit tests for password hashing and sign-in tokens.

import { expect, test } from '@jest/globals';
import { hashPassword, verifyPassword } from '../src/modules/auth/password.js';
import { createToken, verifyToken } from '../src/modules/auth/token.js';

const secret = 'a-secret-that-is-at-least-32-characters-long';

test('a password verifies only against its own hash, and hashes are salted', async () => {
  const hash = await hashPassword('correct horse');
  expect(await verifyPassword('correct horse', hash)).toBe(true);
  expect(await verifyPassword('wrong horse', hash)).toBe(false);
  expect(await verifyPassword('x', 'not-a-hash')).toBe(false);
  expect(await hashPassword('correct horse')).not.toBe(hash);
});

test('a token returns its user id until it expires', () => {
  const now = 1_000_000_000_000;
  const token = createToken('user-1', secret, { now, ttlSeconds: 60 });
  expect(verifyToken(token, secret, { now })).toBe('user-1');
  expect(verifyToken(token, secret, { now: now + 59_000 })).toBe('user-1');
  expect(verifyToken(token, secret, { now: now + 61_000 })).toBeNull();
});

test('a forged, tampered, or malformed token is refused', () => {
  const token = createToken('user-1', secret);
  const [payload, signature] = token.split('.');
  const forged = Buffer.from(JSON.stringify({ sub: 'admin', exp: 9_999_999_999 })).toString('base64url');

  expect(verifyToken(token, 'another-secret-another-secret-123456')).toBeNull();
  expect(verifyToken(`${forged}.${signature}`, secret)).toBeNull();
  expect(verifyToken(`${payload}.`, secret)).toBeNull();
  expect(verifyToken('garbage', secret)).toBeNull();
  expect(verifyToken(undefined, secret)).toBeNull();
  expect(verifyToken(`${token}.extra`, secret)).toBeNull();
});
