// Database test of the staff workflow service (needs TEST_DATABASE_URL).

import { expect, test } from '@jest/globals';
import { randomUUID } from 'node:crypto';
import { createDatabasePool } from '../src/db/pool.js';
import { runMigrations } from '../src/db/migrate.js';
import { createCategory } from '../src/modules/category/category.model.js';
import { createDepartment } from '../src/modules/department/department.model.js';
import { createUser } from '../src/modules/user/user.model.js';
import { fileReport } from '../src/modules/reports/reports.service.js';
import { placementMetrics } from '../src/modules/evaluation/evaluation.model.js';
import { listEvents, findTicket, findReport } from '../src/modules/tickets/tickets.model.js';
import * as workflow from '../src/modules/tickets/tickets.service.js';

const databaseTest = process.env.TEST_DATABASE_URL ? test : test.skip;

databaseTest('workflow service: place, review, move, merge, close', async () => {
  const pool = createDatabasePool(process.env.TEST_DATABASE_URL);

  try {
    await runMigrations(pool);

    const tag = randomUUID().slice(0, 8);
    const it = await createDepartment(pool, { name: `IT-${tag}` });
    const other = await createDepartment(pool, { name: `Facilities-${tag}` });
    const category = await createCategory(pool, { name: `Network-${tag}` });
    const mkUser = (name, role, departmentId = null) =>
      createUser(pool, {
        email: `${name}-${tag}@example.invalid`,
        passwordHash: 'x',
        displayName: name,
        role,
        departmentId,
      });
    const staff = await mkUser('staff', 'staff', it.id);
    const outsider = await mkUser('outsider', 'staff', other.id);
    const student = await mkUser('student', 'student');
    const report = (n) => ({
      reporterUserId: student.id,
      categoryId: category.id,
      title: `wifi ${n}`,
      description: 'wifi is down',
    });

    // The algorithm opens ticket A, attaches a second report to it, and opens ticket B.
    const first = await fileReport(pool, report(1));
    const A = first.ticket;
    const attached = await fileReport(pool, report(2), { ticketId: A.id, similarityScore: 0.7 });
    const second = await fileReport(pool, report(3));
    const B = second.ticket;

    await expect(
      fileReport(pool, report(4), { ticketId: A.id }),
    ).rejects.toMatchObject({ code: 'bad_placement' });

    // Staff grade the placements. Moving or merging later does not change a grade.
    await workflow.recordVerdict(pool, { reportId: first.report.id, userId: staff.id, verdict: 'right' });
    await workflow.recordVerdict(pool, { reportId: attached.report.id, userId: staff.id, verdict: 'wrong' });
    await workflow.recordVerdict(pool, { reportId: second.report.id, userId: staff.id, verdict: 'wrong' });
    await expect(
      workflow.recordVerdict(pool, { reportId: first.report.id, userId: student.id, verdict: 'right' }),
    ).rejects.toMatchObject({ code: 'forbidden' });

    await workflow.rejectReport(pool, { reportId: attached.report.id, userId: staff.id, toTicketId: B.id });
    expect((await findReport(pool, attached.report.id)).master_ticket_id).toBe(B.id);

    const metrics = await placementMetrics(pool);
    expect(metrics.fp).toBeGreaterThanOrEqual(1);
    expect(metrics.fn).toBeGreaterThanOrEqual(1);
    expect(metrics.tn).toBeGreaterThanOrEqual(1);

    // Department scope and the status path.
    await workflow.setTicketDepartment(pool, { ticketId: A.id, userId: staff.id, departmentId: it.id });
    await expect(
      workflow.changeTicketStatus(pool, { ticketId: A.id, userId: outsider.id, to: 'in_progress' }),
    ).rejects.toMatchObject({ code: 'forbidden' });
    await expect(
      workflow.changeTicketStatus(pool, { ticketId: A.id, userId: staff.id, to: 'closed' }),
    ).rejects.toMatchObject({ code: 'illegal_transition' });

    // Merge B into A, then close A. Closing settles every active report with one event each.
    await workflow.mergeTickets(pool, { sourceTicketId: B.id, targetTicketId: A.id, userId: staff.id });
    expect((await findTicket(pool, B.id)).status).toBe('merged');
    for (const to of ['in_progress', 'resolved', 'closed']) {
      await workflow.changeTicketStatus(pool, { ticketId: A.id, userId: staff.id, to });
    }

    const events = await listEvents(pool, A.id);
    const closeEvent = events.filter((e) => e.kind === 'status' && e.to_value === 'closed')[0];
    const settled = events.filter((e) => e.kind === 'child_status' && e.to_value === 'closed');
    expect(settled).toHaveLength(3);
    expect(settled.every((e) => BigInt(e.id) < BigInt(closeEvent.id))).toBe(true);

    await expect(
      workflow.setTicketUrgency(pool, { ticketId: A.id, userId: staff.id, urgency: 'high' }),
    ).rejects.toMatchObject({ code: 'ticket_not_open' });
    await expect(
      workflow.addComment(pool, { ticketId: A.id, userId: staff.id, body: 'closed, thanks' }),
    ).resolves.toMatchObject({ kind: 'comment' });

    // History is append-only.
    await expect(pool.query('UPDATE public.ticket_events SET body = $1', ['x'])).rejects.toThrow(/kept/);
  } finally {
    await pool.end();
  }
});
