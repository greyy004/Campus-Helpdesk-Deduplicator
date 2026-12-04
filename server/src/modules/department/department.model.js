export async function createDepartment(db, { tenantId, name, description = '' }) {
  const result = await db.query(
    `INSERT INTO public.departments (tenant_id, name, description)
     VALUES ($1, $2, $3)
     RETURNING id, tenant_id, name, description, is_active, created_at`,
    [tenantId, name, description],
  );

  return result.rows[0];
}

export async function listDepartments(db, tenantId) {
  const result = await db.query(
    `SELECT id, tenant_id, name, description, is_active
     FROM public.departments
     WHERE tenant_id = $1
     ORDER BY name`,
    [tenantId],
  );

  return result.rows;
}
