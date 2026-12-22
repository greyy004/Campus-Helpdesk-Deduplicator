// SQL for users.

const userColumns = 'id, email, password_hash, display_name, role, department_id';

// Inserts a user.
export async function createUser(
  db,
  { email, passwordHash, displayName, role = 'student', departmentId = null },
) {
  const result = await db.query(
    `INSERT INTO public.users (email, password_hash, display_name, role, department_id)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING ${userColumns}`,
    [email, passwordHash, displayName, role, departmentId],
  );

  return result.rows[0];
}

// Finds a user by email, ignoring case.
export async function findUserByEmail(db, email) {
  const result = await db.query(
    `SELECT ${userColumns} FROM public.users WHERE lower(email) = lower($1)`,
    [email],
  );

  return result.rows[0] ?? null;
}

// Finds a user by id.
export async function findUserById(db, id) {
  const result = await db.query(
    `SELECT ${userColumns} FROM public.users WHERE id = $1`,
    [id],
  );

  return result.rows[0] ?? null;
}
