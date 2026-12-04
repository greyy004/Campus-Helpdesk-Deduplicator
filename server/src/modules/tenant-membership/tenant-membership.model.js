export async function createTenantMembership(
  db,
  { tenantId, userId, role, departmentId = null },
) {
  const result = await db.query(
    `INSERT INTO public.tenant_memberships (
       tenant_id, user_id, role, department_id
     )
     VALUES ($1, $2, $3, $4)
     RETURNING tenant_id, user_id, role, department_id, status, created_at`,
    [tenantId, userId, role, departmentId],
  );

  return result.rows[0];
}

export async function findTenantMembership(db, tenantId, userId) {
  const result = await db.query(
    `SELECT tenant_id, user_id, role, department_id, status
     FROM public.tenant_memberships
     WHERE tenant_id = $1 AND user_id = $2`,
    [tenantId, userId],
  );

  return result.rows[0] ?? null;
}
