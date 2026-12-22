// Admin routes for the algorithm settings.

import { Router } from 'express';
import { authenticate, requireAdmin } from '../../middleware/auth.js';
import { HttpError } from '../../middleware/http-error.js';
import { body, number } from '../../middleware/validate.js';
import { currentModelState, saveModelState } from '../model-state/model-state.model.js';

// Allowed settings and how to validate each.
const SETTINGS = {
  threshold: (v) => number(v, 'threshold', { min: 0, max: 1 }),
  windowDays: (v) => number(v, 'windowDays', { min: 1, max: 365, integer: true }),
  minDepartmentConfidence: (v) => number(v, 'minDepartmentConfidence', { min: 0, max: 1 }),
};

// Builds the settings router.
export function settingsRoutes({ pool, secret }) {
  const router = Router();
  const admin = [authenticate({ pool, secret }), requireAdmin];

  // Returns the current settings.
  router.get('/settings', ...admin, async (_request, response) => {
    response.json({ settings: (await currentModelState(pool, 'settings'))?.data ?? {} });
  });

  // Saves changed settings as a new model_state row.
  router.patch('/settings', ...admin, async (request, response) => {
    const input = body(request);
    const next = { ...((await currentModelState(pool, 'settings'))?.data ?? {}) };
    const keys = Object.keys(input);

    if (keys.length === 0) throw new HttpError(400, 'send at least one setting');
    for (const key of keys) {
      if (!SETTINGS[key]) throw new HttpError(400, `unknown setting: ${key}`);
      next[key] = SETTINGS[key](input[key]);
    }

    await saveModelState(pool, { key: 'settings', data: next, createdByUserId: request.user.id });
    response.json({ settings: next });
  });

  return router;
}
