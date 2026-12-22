// Builds the Express app and mounts all routes.

import cors from 'cors';
import express from 'express';
import { errorHandler, notFound } from './middleware/http-error.js';
import { analyticsRoutes } from './modules/analytics/analytics.routes.js';
import { authRoutes } from './modules/auth/auth.routes.js';
import { categoryRoutes } from './modules/category/category.routes.js';
import { departmentRoutes } from './modules/department/department.routes.js';
import { reportRoutes } from './modules/reports/reports.routes.js';
import { settingsRoutes } from './modules/settings/settings.routes.js';
import { ticketRoutes } from './modules/tickets/tickets.routes.js';

// Creates the app; without a pool and secret only /api/health is served.
export function createApp({ pool, secret } = {}) {
  const app = express();

  app.use(cors());
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (_request, response) => {
    response.json({
      status: 'ok',
      service: 'secluva-api',
    });
  });

  if (pool && secret) {
    const deps = { pool, secret };

    app.use(
      '/api',
      authRoutes(deps),
      departmentRoutes(deps),
      categoryRoutes(deps),
      settingsRoutes(deps),
      reportRoutes(deps),
      ticketRoutes(deps),
      analyticsRoutes(deps),
    );
  }

  app.use(notFound);
  app.use(errorHandler);

  return app;
}

export default createApp();
