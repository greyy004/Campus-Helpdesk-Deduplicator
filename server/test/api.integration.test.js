// Database test of the HTTP API across roles (needs TEST_DATABASE_URL).

import { afterAll, beforeAll, expect, test } from '@jest/globals';
import { randomUUID } from 'node:crypto';
import { createApp } from '../src/app.js';
import { createDatabasePool } from '../src/db/pool.js';
import { runMigrations } from '../src/db/migrate.js';
import { hashPassword } from '../src/modules/auth/password.js';
import { createUser } from '../src/modules/user/user.model.js';

const databaseTest = process.env.TEST_DATABASE_URL ? test : test.skip;
const secret = 'a-secret-that-is-at-least-32-characters-long';
let pool;
let server;
let base;

beforeAll(async () => {
  if (!process.env.TEST_DATABASE_URL) return;
  pool = createDatabasePool(process.env.TEST_DATABASE_URL);
  await runMigrations(pool);
  await new Promise((resolve) => {
    server = createApp({ pool, secret }).listen(0, resolve);
  });
  base = `http://localhost:${server.address().port}/api`;
});

afterAll(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  if (pool) await pool.end();
});

async function call(method, path, { token, body, raw } = {}) {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: {
      ...(body !== undefined || raw ? { 'content-type': 'application/json' } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: raw ?? (body === undefined ? undefined : JSON.stringify(body)),
  });
  const text = await response.text();
  return { status: response.status, json: text ? JSON.parse(text) : null };
}

databaseTest('the API runs the report-to-ticket workflow with roles', async () => {
  const tag = randomUUID().slice(0, 8);
  const password = 'password-123';
  await createUser(pool, {
    email: `admin-${tag}@example.invalid`,
    passwordHash: await hashPassword(password),
    displayName: 'Admin',
    role: 'admin',
  });

  // Sign-in and errors.
  expect((await call('POST', '/auth/login', { body: { email: `admin-${tag}@example.invalid`, password: 'nope-nope' } })).status).toBe(401);
  const adminLogin = await call('POST', '/auth/login', { body: { email: `admin-${tag}@example.invalid`, password } });
  expect(adminLogin.status).toBe(200);
  const admin = adminLogin.json.token;
  expect((await call('GET', '/auth/me')).status).toBe(401);
  expect((await call('GET', '/auth/me', { token: 'bad.token' })).status).toBe(401);
  expect((await call('POST', '/auth/login', { raw: '{not json' })).status).toBe(400);
  expect((await call('GET', '/nothing-here', { token: admin })).status).toBe(404);

  // Admin sets up the campus and a staff account.
  const dep = (await call('POST', '/departments', { token: admin, body: { name: `IT-${tag}` } })).json.department;
  const cat = (await call('POST', '/categories', { token: admin, body: { name: `Net-${tag}` } })).json.category;
  expect((await call('POST', '/departments', { token: admin, body: { name: `IT-${tag}` } })).status).toBe(409);
  const staffUser = await call('POST', '/users', {
    token: admin,
    body: { email: `staff-${tag}@example.invalid`, password, displayName: 'Staff', role: 'staff', departmentId: dep.id },
  });
  expect(staffUser.status).toBe(201);
  const staff = (await call('POST', '/auth/login', { body: { email: `staff-${tag}@example.invalid`, password } })).json.token;
  expect((await call('PATCH', '/settings', { token: admin, body: { threshold: 0.5 } })).json.settings.threshold).toBe(0.5);
  expect((await call('PATCH', '/settings', { token: admin, body: { threshold: 7 } })).status).toBe(400);
  expect((await call('PATCH', '/settings', { token: staff, body: { threshold: 0.5 } })).status).toBe(403);

  // A student registers (cannot become staff), and reports twice.
  const register = await call('POST', '/auth/register', {
    body: { email: `stu-${tag}@example.invalid`, password, displayName: 'Stu', role: 'admin' },
  });
  expect(register.status).toBe(400);
  const student = (await call('POST', '/auth/register', {
    body: { email: `stu-${tag}@example.invalid`, password, displayName: 'Stu' },
  })).json.token;

  const unique = `zq${tag.replace(/[^a-z]/g, 'x')}`;
  const draft = (title, description) => ({ categoryId: cat.id, title, description });
  const first = await call('POST', '/reports', { token: student, body: draft(`wifi down ${unique}`, 'the internet network is down') });
  expect(first.status).toBe(201);
  expect(first.json.placement.attached).toBe(false);

  const suggestions = await call('POST', '/reports/suggestions', { token: student, body: draft(`${unique} wifi not working`, 'network internet down again') });
  expect(suggestions.json.suggestions[0].ticketId).toBe(first.json.ticket.id);

  const second = await call('POST', '/reports', { token: student, body: draft(`${unique} wifi not working`, 'network internet down again') });
  expect(second.json.placement.attached).toBe(true);
  expect(second.json.ticket.id).toBe(first.json.ticket.id);
  expect((await call('POST', '/reports', { token: student, body: { title: 'x' } })).status).toBe(400);
  expect((await call('GET', '/reports/me', { token: student })).json.reports).toHaveLength(2);

  // Students cannot use staff routes. Staff triage the ticket.
  expect((await call('GET', '/tickets', { token: student })).status).toBe(403);
  expect((await call('POST', `/reports/${second.json.report.id}/verdict`, { token: student, body: { verdict: 'right' } })).status).toBe(403);
  const ticketId = first.json.ticket.id;

  expect((await call('PATCH', `/tickets/${ticketId}/department`, { token: staff, body: { departmentId: dep.id } })).status).toBe(200);
  expect((await call('PATCH', `/tickets/${ticketId}/urgency`, { token: staff, body: { urgency: 'high' } })).status).toBe(200);
  expect((await call('PATCH', `/tickets/${ticketId}/urgency`, { token: staff, body: { urgency: 'extreme' } })).status).toBe(400);
  expect((await call('PATCH', `/tickets/${ticketId}/status`, { token: staff, body: { to: 'closed' } })).status).toBe(409);
  expect((await call('POST', `/reports/${second.json.report.id}/verdict`, { token: staff, body: { verdict: 'right' } })).status).toBe(201);

  const queue = await call('GET', '/tickets', { token: staff });
  expect(queue.json.tickets.find((t) => t.id === ticketId)).toMatchObject({ reportCount: 2, staffUrgency: 'high' });
  const detail = await call('GET', `/tickets/${ticketId}`, { token: staff });
  expect(detail.json.reports).toHaveLength(2);
  expect(detail.json.events.map((e) => e.kind)).toEqual(expect.arrayContaining(['department', 'urgency', 'verdict']));

  expect((await call('GET', '/analytics/placement', { token: staff })).json.metrics.reviewed).toBeGreaterThanOrEqual(1);

  // A reporter may comment on their own ticket, and withdraw a report (withdrawn reports leave the grading).
  expect((await call('POST', `/tickets/${ticketId}/comments`, { token: student, body: { body: 'still down' } })).status).toBe(201);
  expect((await call('POST', `/reports/${second.json.report.id}/withdraw`, { token: student })).status).toBe(200);
  expect((await call('POST', `/reports/${second.json.report.id}/withdraw`, { token: student })).status).toBe(409);

  expect((await call('GET', '/analytics/thresholds', { token: staff })).status).toBe(200);
});
