// Sign-in and role checks for routes.

import { verifyToken } from '../modules/auth/token.js';
import { findUserById } from '../modules/user/user.model.js';
import { HttpError } from './http-error.js';

// Reads the bearer token and sets request.user, or answers 401.
export function authenticate({ pool, secret }) {
  return async (request, _response, next) => {
    const header = request.get('authorization') ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    const userId = token ? verifyToken(token, secret) : null;
    const user = userId ? await findUserById(pool, userId) : null;

    if (!user) throw new HttpError(401, 'sign in first');

    request.user = user;
    next();
  };
}

// Allows only the listed roles, otherwise answers 403.
export function requireRole(...roles) {
  return (request, _response, next) => {
    if (!roles.includes(request.user.role)) throw new HttpError(403, 'not allowed for your role');
    next();
  };
}

// Staff or admin only.
export const requireStaff = requireRole('staff', 'admin');
// Admin only.
export const requireAdmin = requireRole('admin');
