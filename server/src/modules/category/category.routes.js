// Category routes.

import { Router } from 'express';
import { authenticate, requireAdmin } from '../../middleware/auth.js';
import { body, text } from '../../middleware/validate.js';
import { createCategory, listCategories } from './category.model.js';

// Builds the categories router.
export function categoryRoutes({ pool, secret }) {
  const router = Router();
  const signedIn = authenticate({ pool, secret });

  // Lists categories.
  router.get('/categories', signedIn, async (_request, response) => {
    response.json({ categories: await listCategories(pool) });
  });

  // Admin creates a category.
  router.post('/categories', signedIn, requireAdmin, async (request, response) => {
    const category = await createCategory(pool, { name: text(body(request).name, 'name', { max: 100 }) });
    response.status(201).json({ category });
  });

  return router;
}
