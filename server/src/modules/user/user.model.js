export async function createUser(db, { email, passwordHash, displayName }) {
  const result = await db.query(
    `INSERT INTO public.users (email, password_hash, display_name)
     VALUES ($1, $2, $3)
     RETURNING id, email, password_hash, display_name, status, created_at`,
    [email, passwordHash, displayName],
  );

  return result.rows[0];
}

export async function findUserByEmail(db, email) {
  const result = await db.query(
    `SELECT id, email, password_hash, display_name, status
     FROM public.users
     WHERE lower(email) = lower($1)`,
    [email],
  );

  return result.rows[0] ?? null;
}
