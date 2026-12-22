// SQL for child reports.

// Inserts a child report.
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
  const result = await db.query(
    `INSERT INTO public.child_reports (
       master_ticket_id, auto_master_ticket_id, reporter_user_id, category_id, title,
       description, similarity_score, department_suggestion_id, urgency_score
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     RETURNING id, master_ticket_id, auto_master_ticket_id, reporter_user_id, category_id,
               title, description, similarity_score, department_suggestion_id,
               urgency_score, status, created_at`,
    [
      masterTicketId,
      autoMasterTicketId,
      reporterUserId,
      categoryId,
      title,
      description,
      similarityScore,
      departmentSuggestionId,
      urgencyScore,
    ],
  );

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
