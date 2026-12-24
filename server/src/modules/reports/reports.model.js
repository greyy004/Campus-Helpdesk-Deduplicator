// SQL for child reports.

// Inserts a report and its placement together.
export async function insertReport(
  db,
  {
    masterTicketId,
    autoMasterTicketId = null,
    reporterUserId,
    categoryId,
    title,
    description,
    similarityScore = null,
    departmentSuggestionId = null,
    urgencyScore = 0,
  },
) {
  const report = await db.query(
    `INSERT INTO public.child_reports
       (master_ticket_id, reporter_user_id, category_id, title, description)
     VALUES ($1, $2, $3, $4, $5) RETURNING id`,
    [masterTicketId, reporterUserId, categoryId, title, description],
  );
  const id = report.rows[0].id;

  await db.query(
    `INSERT INTO public.placements (
       child_report_id, auto_master_ticket_id, similarity_score,
       department_suggestion_id, urgency_score
     ) VALUES ($1, $2, $3, $4, $5)`,
    [id, autoMasterTicketId, similarityScore, departmentSuggestionId, urgencyScore],
  );

  const result = await db.query('SELECT * FROM public.report_details WHERE id = $1', [id]);

  return result.rows[0];
}

// Lists one user's reports, newest first.
export async function listReportsByReporter(db, reporterUserId) {
  const result = await db.query(
    `SELECT id, master_ticket_id, title, status, created_at
     FROM public.child_reports WHERE reporter_user_id = $1 ORDER BY created_at DESC`,
    [reporterUserId],
  );

  return result.rows;
}
