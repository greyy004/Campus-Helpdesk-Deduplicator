export async function createCategory(
  db,
  { tenantId, name, defaultDepartmentId = null, description = '' },
) {
  const result = await db.query(
    `INSERT INTO public.categories (
       tenant_id, name, default_department_id, description
     )
     VALUES ($1, $2, $3, $4)
     RETURNING id, tenant_id, name, default_department_id, description, is_active, created_at`,
    [tenantId, name, defaultDepartmentId, description],
  );

  return result.rows[0];
}

export async function listCategories(db, tenantId) {
  const result = await db.query(
    `SELECT id, tenant_id, name, default_department_id, description, is_active
     FROM public.categories
     WHERE tenant_id = $1
     ORDER BY name`,
    [tenantId],
  );

  return result.rows;
}
