// Workflow service: each function is one staff or reporter decision in one transaction.

import { withTransaction } from '../../db/transaction.js';
import { findDepartment } from '../department/department.model.js';
import { findUserById } from '../user/user.model.js';
import * as model from './tickets.model.js';
import {
  ACTIVE_REPORT_STATUSES,
  STAFF_REPORT_STATUSES,
  URGENCY_LEVELS,
  VERDICTS,
  WorkflowError,
  assertStaffScope,
  assertTicketOpen,
  assertTicketWorkable,
  canChangeTicketStatus,
  isStaffOrAdmin,
} from './tickets.rules.js';

// Loads the acting user or throws.
async function loadActor(db, userId) {
  const actor = await findUserById(db, userId);
  if (!actor) throw new WorkflowError('unknown_user', 'user not found');
  return actor;
}

// Locks and returns a ticket or throws not_found.
async function loadLockedTicket(db, ticketId) {
  const tickets = await model.lockTickets(db, [ticketId]);
  const ticket = tickets.get(ticketId);
  if (!ticket) throw new WorkflowError('not_found', 'ticket not found');
  return ticket;
}

// Locks a report's ticket and the report, or throws if it moved.
async function loadLockedReport(db, reportId) {
  const first = await model.findReport(db, reportId);
  if (!first) throw new WorkflowError('not_found', 'report not found');

  const ticket = await loadLockedTicket(db, first.master_ticket_id);
  const report = await model.lockReport(db, reportId);

  if (report.master_ticket_id !== ticket.id) {
    throw new WorkflowError('conflict', 'the report moved while this decision ran, try again');
  }

  return { report, ticket };
}

// Adds a comment to a ticket.
export function addComment(pool, { ticketId, userId, body, reportId = null }) {
  return withTransaction(pool, async (db) => {
    await loadActor(db, userId);
    const ticket = await model.findTicket(db, ticketId);
    if (!ticket) throw new WorkflowError('not_found', 'ticket not found');
    if (reportId) {
      const report = await model.findReport(db, reportId);
      if (!report || report.master_ticket_id !== ticketId) {
        throw new WorkflowError('wrong_ticket', 'the report does not belong to this ticket');
      }
    }

    return model.insertEvent(db, { ticketId, reportId, userId, kind: 'comment', body });
  });
}

// Moves a ticket one step; closing also closes its active reports.
export function changeTicketStatus(pool, { ticketId, userId, to }) {
  return withTransaction(pool, async (db) => {
    const actor = await loadActor(db, userId);
    const ticket = await loadLockedTicket(db, ticketId);
    assertTicketWorkable(ticket);
    assertStaffScope(actor, ticket);

    if (!canChangeTicketStatus(ticket.status, to)) {
      throw new WorkflowError('illegal_transition', `illegal status change ${ticket.status} -> ${to}`);
    }

    if (to === 'closed') {
      for (const report of await model.listActiveReports(db, ticketId, ACTIVE_REPORT_STATUSES)) {
        await model.setReportStatus(db, report.id, 'closed');
        await model.insertEvent(db, {
          ticketId,
          reportId: report.id,
          userId,
          kind: 'child_status',
          from: report.status,
          to: 'closed',
        });
      }
    }

    await model.setTicketStatus(db, ticketId, to);
    return model.insertEvent(db, {
      ticketId,
      userId,
      kind: 'status',
      from: ticket.status,
      to,
    });
  });
}

// Assigns a department to a ticket.
export function setTicketDepartment(pool, { ticketId, userId, departmentId }) {
  return withTransaction(pool, async (db) => {
    const actor = await loadActor(db, userId);
    const ticket = await loadLockedTicket(db, ticketId);
    assertTicketWorkable(ticket);
    assertStaffScope(actor, ticket);

    const department = await findDepartment(db, departmentId);
    if (!department?.is_active) {
      throw new WorkflowError('bad_department', 'department does not exist or is not active');
    }
    if (ticket.department_id === departmentId) {
      throw new WorkflowError('no_change', 'department did not change');
    }

    await model.setTicketDepartment(db, ticketId, departmentId);
    return model.insertEvent(db, {
      ticketId,
      userId,
      kind: 'department',
      from: ticket.department_id,
      to: departmentId,
    });
  });
}

// Sets the staff urgency of a ticket.
export function setTicketUrgency(pool, { ticketId, userId, urgency }) {
  return withTransaction(pool, async (db) => {
    if (!URGENCY_LEVELS.includes(urgency)) {
      throw new WorkflowError('bad_urgency', `urgency must be one of ${URGENCY_LEVELS.join(', ')}`);
    }

    const actor = await loadActor(db, userId);
    const ticket = await loadLockedTicket(db, ticketId);
    assertTicketWorkable(ticket);
    assertStaffScope(actor, ticket);

    if (ticket.staff_urgency === urgency) {
      throw new WorkflowError('no_change', 'urgency did not change');
    }

    await model.setTicketUrgency(db, ticketId, urgency);
    return model.insertEvent(db, {
      ticketId,
      userId,
      kind: 'urgency',
      from: ticket.staff_urgency,
      to: urgency,
    });
  });
}

// Staff set one report to open, in_progress, or resolved.
export function setReportStatus(pool, { reportId, userId, to }) {
  return withTransaction(pool, async (db) => {
    if (!STAFF_REPORT_STATUSES.includes(to)) {
      throw new WorkflowError('bad_status', 'staff can set open, in_progress or resolved');
    }

    const actor = await loadActor(db, userId);
    const { report, ticket } = await loadLockedReport(db, reportId);
    assertTicketWorkable(ticket);
    assertStaffScope(actor, ticket);

    if (!STAFF_REPORT_STATUSES.includes(report.status) || report.status === to) {
      throw new WorkflowError('illegal_transition', `illegal report change ${report.status} -> ${to}`);
    }

    await model.setReportStatus(db, reportId, to);
    return model.insertEvent(db, {
      ticketId: ticket.id,
      reportId,
      userId,
      kind: 'child_status',
      from: report.status,
      to,
    });
  });
}

// Reporter, staff, or admin withdraws a report.
export function withdrawReport(pool, { reportId, userId }) {
  return withTransaction(pool, async (db) => {
    const actor = await loadActor(db, userId);
    const { report, ticket } = await loadLockedReport(db, reportId);
    assertTicketWorkable(ticket);

    const isOwner = report.reporter_user_id === actor.id;
    if (!isOwner) {
      if (!isStaffOrAdmin(actor)) {
        throw new WorkflowError('forbidden', 'only the reporter, staff or an admin can withdraw');
      }
      assertStaffScope(actor, ticket);
    }
    if (!ACTIVE_REPORT_STATUSES.includes(report.status)) {
      throw new WorkflowError('illegal_transition', `a ${report.status} report cannot be withdrawn`);
    }

    await model.setReportStatus(db, reportId, 'withdrawn');
    return model.insertEvent(db, {
      ticketId: ticket.id,
      reportId,
      userId,
      kind: 'child_status',
      from: report.status,
      to: 'withdrawn',
    });
  });
}

// Moves a report to another open ticket of the same category.
export function rejectReport(pool, { reportId, userId, toTicketId }) {
  return withTransaction(pool, async (db) => {
    const actor = await loadActor(db, userId);
    const first = await model.findReport(db, reportId);
    if (!first) throw new WorkflowError('not_found', 'report not found');
    if (first.master_ticket_id === toTicketId) {
      throw new WorkflowError('no_change', 'the report is already in that ticket');
    }

    const tickets = await model.lockTickets(db, [first.master_ticket_id, toTicketId]);
    const source = tickets.get(first.master_ticket_id);
    const target = tickets.get(toTicketId);
    const report = await model.lockReport(db, reportId);

    if (report.master_ticket_id !== source.id) {
      throw new WorkflowError('conflict', 'the report moved while this decision ran, try again');
    }
    assertStaffScope(actor, source);
    assertTicketOpen(source);
    if (!target) throw new WorkflowError('not_found', 'target ticket not found');
    assertTicketOpen(target);
    if (target.category_id !== report.category_id) {
      throw new WorkflowError('wrong_category', 'the target ticket is in another category');
    }
    if (!ACTIVE_REPORT_STATUSES.includes(report.status) || report.status === 'resolved') {
      throw new WorkflowError('illegal_transition', 'only an open or in-progress report can be moved');
    }

    await model.moveReport(db, reportId, toTicketId);
    return model.insertEvent(db, {
      ticketId: source.id,
      reportId,
      userId,
      kind: 'reject',
      from: source.id,
      to: toTicketId,
    });
  });
}

// Merges a duplicate ticket into another; all reports move to the target.
export function mergeTickets(pool, { sourceTicketId, targetTicketId, userId }) {
  return withTransaction(pool, async (db) => {
    if (sourceTicketId === targetTicketId) {
      throw new WorkflowError('no_change', 'a ticket cannot merge into itself');
    }

    const actor = await loadActor(db, userId);
    const tickets = await model.lockTickets(db, [sourceTicketId, targetTicketId]);
    const source = tickets.get(sourceTicketId);
    const target = tickets.get(targetTicketId);
    if (!source || !target) throw new WorkflowError('not_found', 'ticket not found');

    assertStaffScope(actor, source);
    assertTicketOpen(source);
    assertTicketOpen(target);
    if (source.category_id !== target.category_id) {
      throw new WorkflowError('wrong_category', 'only tickets of one category can merge');
    }

    await model.setTicketStatus(db, sourceTicketId, 'merged');
    await model.moveAllReports(db, sourceTicketId, targetTicketId);
    return model.insertEvent(db, {
      ticketId: sourceTicketId,
      userId,
      kind: 'merge',
      from: sourceTicketId,
      to: targetTicketId,
    });
  });
}

// Staff grade a placement right or wrong; the latest verdict counts.
export function recordVerdict(pool, { reportId, userId, verdict }) {
  return withTransaction(pool, async (db) => {
    if (!VERDICTS.includes(verdict)) {
      throw new WorkflowError('bad_verdict', 'a verdict is right or wrong');
    }

    const actor = await loadActor(db, userId);
    if (!isStaffOrAdmin(actor)) {
      throw new WorkflowError('forbidden', 'only staff or an admin can record a verdict');
    }

    const { report, ticket } = await loadLockedReport(db, reportId);
    if (report.auto_master_ticket_id === null) {
      throw new WorkflowError('not_graded', 'a manual placement is not graded');
    }
    if (report.status === 'withdrawn') {
      throw new WorkflowError('not_graded', 'a withdrawn report is not graded');
    }

    return model.insertEvent(db, {
      ticketId: ticket.id,
      reportId,
      userId,
      kind: 'verdict',
      to: verdict,
    });
  });
}
