// SQL for categories.

// Inserts a category.
export async function createCategory(db, { name }) {
  const result = await db.query(
    `INSERT INTO public.categories (name)
     VALUES ($1)
     RETURNING id, name, is_active`,
    [name],
  );

  return result.rows[0];
}

// Lists all categories by name.
export async function listCategories(db) {
  const result = await db.query(
    'SELECT id, name, is_active FROM public.categories ORDER BY name',
  );

  return result.rows;
}
