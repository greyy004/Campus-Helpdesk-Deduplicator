// Routes for duplicate-detection analytics.

import { Router } from 'express';
import { authenticate, requireStaff } from '../../middleware/auth.js';
import { metricsBySimilarityBucket, placementMetrics } from '../evaluation/evaluation.model.js';

// Builds the analytics router.
export function analyticsRoutes({ pool, secret }) {
  const router = Router();
  const staff = [authenticate({ pool, secret }), requireStaff];

  // Precision, recall, and counts.
  router.get('/analytics/placement', ...staff, async (_request, response) => {
    response.json({ metrics: await placementMetrics(pool) });
  });

  // Precision per similarity bucket.
  router.get('/analytics/thresholds', ...staff, async (_request, response) => {
    response.json({ buckets: await metricsBySimilarityBucket(pool) });
  });

  return router;
}
