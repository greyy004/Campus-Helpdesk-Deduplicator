export async function createTenant(db, { name, slug }) {
  const result = await db.query(
    `INSERT INTO public.tenants (name, slug)
     VALUES ($1, $2)
     RETURNING id, name, slug, status, settings, created_at`,
    [name, slug],
  );

  return result.rows[0];
}

export async function findTenantBySlug(db, slug) {
  const result = await db.query(
    `SELECT id, name, slug, status, settings, created_at
     FROM public.tenants
     WHERE slug = $1`,
    [slug],
  );

  return result.rows[0] ?? null;
}
