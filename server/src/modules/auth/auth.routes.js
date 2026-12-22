// Routes for register, login, current user, and admin-created accounts.

import { Router } from 'express';
import { HttpError } from '../../middleware/http-error.js';
import { authenticate, requireAdmin } from '../../middleware/auth.js';
import { body, oneOf, text, uuid } from '../../middleware/validate.js';
import { createUser, findUserByEmail } from '../user/user.model.js';
import { hashPassword, verifyPassword } from './password.js';
import { createToken } from './token.js';

// Picks the user fields safe to send to the client.
const publicUser = ({ id, email, display_name: displayName, role, department_id: departmentId }) => ({
  id,
  email,
  displayName,
  role,
  departmentId,
});

// Builds the auth router.
export function authRoutes({ pool, secret }) {
  const router = Router();
  const signedIn = authenticate({ pool, secret });

  const readNewUser = (input, roles) => ({
    email: text(input.email, 'email', { max: 254 }),
    password: text(input.password, 'password', { min: 8, max: 200 }),
    displayName: text(input.displayName, 'displayName', { max: 100 }),
    role: input.role === undefined ? 'student' : oneOf(input.role, 'role', roles),
  });

  // Creates a student or faculty account.
  router.post('/auth/register', async (request, response) => {
    const input = readNewUser(body(request), ['student', 'faculty']);
    const user = await createUser(pool, {
      email: input.email,
      passwordHash: await hashPassword(input.password),
      displayName: input.displayName,
      role: input.role,
    });

    response.status(201).json({ token: createToken(user.id, secret), user: publicUser(user) });
  });

  // Checks credentials and returns a token.
  router.post('/auth/login', async (request, response) => {
    const input = body(request);
    const user = await findUserByEmail(pool, text(input.email, 'email', { max: 254 }));
    const ok =
      user && (await verifyPassword(text(input.password, 'password', { max: 200 }), user.password_hash));

    if (!ok) throw new HttpError(401, 'wrong email or password');

    response.json({ token: createToken(user.id, secret), user: publicUser(user) });
  });

  // Stateless logout; the client drops its token.
  router.post('/auth/logout', (_request, response) => {
    response.status(204).end();
  });

  // Returns the signed-in user.
  router.get('/auth/me', signedIn, (request, response) => {
    response.json({ user: publicUser(request.user) });
  });

  // Admin creates any account.
  router.post('/users', signedIn, requireAdmin, async (request, response) => {
    const input = body(request);
    const fields = readNewUser(input, ['student', 'faculty', 'staff', 'admin']);
    const user = await createUser(pool, {
      email: fields.email,
      passwordHash: await hashPassword(fields.password),
      displayName: fields.displayName,
      role: fields.role,
      departmentId: fields.role === 'staff' ? uuid(input.departmentId, 'departmentId') : null,
    });

    response.status(201).json({ user: publicUser(user) });
  });

  return router;
}
