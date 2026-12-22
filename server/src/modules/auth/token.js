// Signed sign-in tokens.

import { createHmac, timingSafeEqual } from 'node:crypto';

// HMAC-SHA256 signature of the data.
const sign = (data, secret) => createHmac('sha256', secret).update(data).digest('base64url');

// Makes a token holding the user id and expiry.
export function createToken(userId, secret, { ttlSeconds = 8 * 60 * 60, now = Date.now() } = {}) {
  const payload = Buffer.from(
    JSON.stringify({ sub: userId, exp: Math.floor(now / 1000) + ttlSeconds }),
  ).toString('base64url');
  return `${payload}.${sign(payload, secret)}`;
}

// Returns the user id, or null if the token is invalid or expired.
export function verifyToken(token, secret, { now = Date.now() } = {}) {
  if (typeof token !== 'string') return null;
  const [payload, signature, extra] = token.split('.');
  if (!payload || !signature || extra !== undefined) return null;

  const expected = Buffer.from(sign(payload, secret));
  const actual = Buffer.from(signature);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;

  try {
    const { sub, exp } = JSON.parse(Buffer.from(payload, 'base64url').toString());
    return typeof sub === 'string' && exp > Math.floor(now / 1000) ? sub : null;
  } catch {
    return null;
  }
}
