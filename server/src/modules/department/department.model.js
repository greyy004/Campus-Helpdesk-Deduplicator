// SQL for departments.

// Inserts a department.
export async function createDepartment(db, { name }) {
  const result = await db.query(
    `INSERT INTO public.departments (name)
     VALUES ($1)
     RETURNING id, name, is_active`,
    [name],
  );

  return result.rows[0];
}

// Finds a department by id.
export async function findDepartment(db, id) {
  const result = await db.query(
    'SELECT id, name, is_active FROM public.departments WHERE id = $1',
    [id],
  );

  return result.rows[0] ?? null;
}

// Lists all departments by name.
export async function listDepartments(db) {
  const result = await db.query(
    'SELECT id, name, is_active FROM public.departments ORDER BY name',
  );

  return result.rows;
}
