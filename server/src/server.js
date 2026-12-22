// Process entry point: checks config, then starts the API.

import 'dotenv/config';
import { createApp } from './app.js';
import { createDatabasePool } from './db/pool.js';

const port = Number(process.env.PORT ?? 3000);

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new RangeError('PORT must be an integer between 1 and 65535');
}

const secret = process.env.SESSION_SECRET;

if (!secret || secret.length < 32) {
  throw new Error('SESSION_SECRET must be set to a random string of at least 32 characters');
}

const app = createApp({ pool: createDatabasePool(), secret });

app.listen(port, () => {
  console.log(`Secluva API listening on http://localhost:${port}`);
});
