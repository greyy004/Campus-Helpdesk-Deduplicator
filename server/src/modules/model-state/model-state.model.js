// SQL for the append-only model_state table.

// Adds a new row for a key.
export async function saveModelState(db, { key, data, createdByUserId = null }) {
  const result = await db.query(
    `INSERT INTO public.model_state (key, data, created_by_user_id)
     VALUES ($1, $2, $3)
     RETURNING id, key, data, created_by_user_id, created_at`,
    [key, data, createdByUserId],
  );

  return result.rows[0];
}

// Returns the newest row for a key, or null.
export async function currentModelState(db, key) {
  const result = await db.query(
    'SELECT id, key, data, created_by_user_id, created_at FROM public.current_model_state WHERE key = $1',
    [key],
  );

  return result.rows[0] ?? null;
}
