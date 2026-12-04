import { expect, test } from '@jest/globals';
import app from '../src/app.js';

test('GET /api/health returns the API status', async () => {
  const response = await fetch(`${process.env.API_URL}/api/health`);

  expect(response.status).toBe(200);

  expect(response.json()).resolves.toEqual({
    status: 'ok',
    service: 'secluva-api',
  });
});