// Department routes.

import { Router } from 'express';
import { authenticate, requireAdmin } from '../../middleware/auth.js';
import { body, text } from '../../middleware/validate.js';
import { createDepartment, listDepartments } from './department.model.js';

// Builds the departments router.
export function departmentRoutes({ pool, secret }) {
  const router = Router();
  const signedIn = authenticate({ pool, secret });

  // Lists departments.
  router.get('/departments', signedIn, async (_request, response) => {
    response.json({ departments: await listDepartments(pool) });
  });

  // Admin creates a department.
  router.post('/departments', signedIn, requireAdmin, async (request, response) => {
    const department = await createDepartment(pool, { name: text(body(request).name, 'name', { max: 100 }) });
    response.status(201).json({ department });
  });

  return router;
}
