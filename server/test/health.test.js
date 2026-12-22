// Health endpoint test.

import { afterAll, beforeAll, expect, test } from '@jest/globals';
import app from '../src/app.js';

let server;
let baseUrl;

beforeAll(async () => {
  await new Promise((resolve) => {
    server = app.listen(0, resolve);
  });
  baseUrl = `http://localhost:${server.address().port}`;
});

afterAll(() => new Promise((resolve) => server.close(resolve)));

test('GET /api/health returns the API status', async () => {
  const response = await fetch(`${baseUrl}/api/health`);

  expect(response.status).toBe(200);
  await expect(response.json()).resolves.toEqual({
    status: 'ok',
    service: 'secluva-api',
  });
});
