// SQL for tickets, report workflow columns, and ticket events.

const ticketColumns =
  'id, category_id, department_id, title, status, staff_urgency, centroid_vector, created_at';
const reportColumns =
  `id, master_ticket_id, auto_master_ticket_id, reporter_user_id, category_id, title,
   description, similarity_score, department_suggestion_id, urgency_score, status, created_at`;

// Inserts a ticket.
export async function createTicket(db, { categoryId, title, centroidVector = {} }) {
  const result = await db.query(
    `INSERT INTO public.master_tickets (category_id, title, centroid_vector)
     VALUES ($1, $2, $3)
     RETURNING ${ticketColumns}`,
    [categoryId, title, centroidVector],
  );

  return result.rows[0];
}

// Finds a ticket by id.
export async function findTicket(db, id) {
  const result = await db.query(
    `SELECT ${ticketColumns} FROM public.master_tickets WHERE id = $1`,
    [id],
  );

  return result.rows[0] ?? null;
}

// Locks tickets in id order and returns them by id.
export async function lockTickets(db, ids) {
  const sorted = [...new Set(ids)].sort();
  const result = await db.query(
    `SELECT ${ticketColumns} FROM public.master_tickets
     WHERE id = ANY($1::uuid[]) ORDER BY id FOR UPDATE`,
    [sorted],
  );

  return new Map(result.rows.map((row) => [row.id, row]));
}

// Finds a report by id.
export async function findReport(db, id) {
  const result = await db.query(
    `SELECT ${reportColumns} FROM public.report_details WHERE id = $1`,
    [id],
  );

  return result.rows[0] ?? null;
}

// Finds a report and locks its row.
export async function lockReport(db, id) {
  const result = await db.query(
    `SELECT ${reportColumns} FROM public.report_details WHERE id = $1 FOR UPDATE`,
    [id],
  );

  return result.rows[0] ?? null;
}

// Lists a ticket's reports that have one of the given statuses.
export async function listActiveReports(db, ticketId, statuses) {
  const result = await db.query(
    `SELECT ${reportColumns} FROM public.report_details
     WHERE master_ticket_id = $1 AND status = ANY($2::text[]) ORDER BY created_at, id`,
    [ticketId, statuses],
  );

  return result.rows;
}

// Updates a ticket's status.
export async function setTicketStatus(db, ticketId, status) {
  await db.query('UPDATE public.master_tickets SET status = $2 WHERE id = $1', [ticketId, status]);
}

// Updates a ticket's department.
export async function setTicketDepartment(db, ticketId, departmentId) {
  await db.query('UPDATE public.master_tickets SET department_id = $2 WHERE id = $1', [
    ticketId,
    departmentId,
  ]);
}

// Updates a ticket's staff urgency.
export async function setTicketUrgency(db, ticketId, urgency) {
  await db.query('UPDATE public.master_tickets SET staff_urgency = $2 WHERE id = $1', [
    ticketId,
    urgency,
  ]);
}

// Updates a report's status.
export async function setReportStatus(db, reportId, status) {
  await db.query('UPDATE public.child_reports SET status = $2 WHERE id = $1', [reportId, status]);
}

// Moves one report to another ticket.
export async function moveReport(db, reportId, ticketId) {
  await db.query('UPDATE public.child_reports SET master_ticket_id = $2 WHERE id = $1', [
    reportId,
    ticketId,
  ]);
}

// Moves every report from one ticket to another.
export async function moveAllReports(db, fromTicketId, toTicketId) {
  await db.query(
    'UPDATE public.child_reports SET master_ticket_id = $2 WHERE master_ticket_id = $1',
    [fromTicketId, toTicketId],
  );
}

// Appends a row to the ticket timeline.
export async function insertEvent(
  db,
  { ticketId, reportId = null, userId, kind, body = null, from = null, to = null },
) {
  const result = await db.query(
    `INSERT INTO public.ticket_events
       (master_ticket_id, child_report_id, user_id, kind, body, from_value, to_value)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id, master_ticket_id, child_report_id, user_id, kind, body,
               from_value, to_value, created_at`,
    [ticketId, reportId, userId, kind, body, from, to],
  );

  return result.rows[0];
}

// Lists a ticket's events in order.
export async function listEvents(db, ticketId) {
  const result = await db.query(
    `SELECT id, master_ticket_id, child_report_id, user_id, kind, body,
            from_value, to_value, created_at
     FROM public.ticket_events WHERE master_ticket_id = $1 ORDER BY id`,
    [ticketId],
  );

  return result.rows;
}

// Open tickets of a category with centroid and report count, for clustering.
export async function listCandidateTickets(db, categoryId) {
  const result = await db.query(
    `SELECT m.id, m.title, m.status, m.category_id, m.created_at, m.centroid_vector,
            (SELECT count(*)::int FROM public.child_reports c WHERE c.master_ticket_id = m.id) AS report_count
     FROM public.master_tickets m
     WHERE m.category_id = $1 AND m.status IN ('open', 'in_progress')`,
    [categoryId],
  );

  return result.rows.map((row) => ({
    id: row.id,
    title: row.title,
    status: row.status,
    categoryId: row.category_id,
    createdAt: row.created_at,
    centroid: row.centroid_vector,
    reportCount: row.report_count,
  }));
}

// Stores a ticket's centroid vector.
export async function setCentroid(db, ticketId, centroidVector) {
  await db.query('UPDATE public.master_tickets SET centroid_vector = $2 WHERE id = $1', [
    ticketId,
    centroidVector,
  ]);
}

// Active tickets with priority inputs, optionally for one department's queue.
export async function listPriorityInputs(db, { departmentId = null } = {}) {
  const result = await db.query(
    `SELECT p.master_ticket_id, p.created_at, p.staff_urgency, p.report_count,
            p.unique_reporters, p.max_urgency, p.last_report_at,
            m.title, m.status, m.category_id, m.department_id
     FROM public.ticket_priority_inputs p
     JOIN public.master_tickets m ON m.id = p.master_ticket_id
     WHERE $1::uuid IS NULL OR EXISTS (
       SELECT 1 FROM public.department_queue q
       WHERE q.master_ticket_id = p.master_ticket_id AND q.department_id = $1)`,
    [departmentId],
  );

  return result.rows;
}

// Lists a ticket's reports.
export async function listTicketReports(db, ticketId) {
  const result = await db.query(
    `SELECT id, reporter_user_id, category_id, title, description, similarity_score,
            department_suggestion_id, urgency_score, status, auto_master_ticket_id, created_at
     FROM public.report_details WHERE master_ticket_id = $1 ORDER BY created_at, id`,
    [ticketId],
  );

  return result.rows;
}

// True if the user reported to this ticket.
export async function userHasReportInTicket(db, userId, ticketId) {
  const result = await db.query(
    'SELECT 1 FROM public.child_reports WHERE master_ticket_id = $1 AND reporter_user_id = $2 LIMIT 1',
    [ticketId, userId],
  );

  return result.rowCount > 0;
}
