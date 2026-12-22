// Workflow rules as plain data and functions; no database.

// Allowed next statuses for each ticket status.
export const TICKET_STATUS_TRANSITIONS = {
  open: ['in_progress'],
  in_progress: ['resolved', 'open'],
  resolved: ['closed', 'in_progress'],
  closed: [],
  merged: [],
};

// Staff urgency levels.
export const URGENCY_LEVELS = ['normal', 'high', 'critical'];

// Report statuses staff can set by hand.
export const STAFF_REPORT_STATUSES = ['open', 'in_progress', 'resolved'];

// Report statuses that still need work.
export const ACTIVE_REPORT_STATUSES = ['open', 'in_progress', 'resolved'];

// Ticket statuses that accept reports, moves, and merges.
export const OPEN_TICKET_STATUSES = ['open', 'in_progress'];

// Allowed verdict values.
export const VERDICTS = ['right', 'wrong'];

// A rule failure with a code that routes map to an HTTP status.
export class WorkflowError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'WorkflowError';
    this.code = code;
  }
}

// True if the ticket may move from one status to the other.
export function canChangeTicketStatus(from, to) {
  return (TICKET_STATUS_TRANSITIONS[from] ?? []).includes(to);
}

// True for staff and admin users.
export function isStaffOrAdmin(user) {
  return user.role === 'staff' || user.role === 'admin';
}

// Staff act on their own department or unassigned tickets; admins on any.
export function canStaffActOnTicket(user, ticket) {
  if (user.role === 'admin') return true;
  if (user.role !== 'staff') return false;
  return ticket.department_id === null || ticket.department_id === user.department_id;
}

// Throws forbidden unless the user may act on the ticket.
export function assertStaffScope(user, ticket) {
  if (!canStaffActOnTicket(user, ticket)) {
    throw new WorkflowError('forbidden', 'only staff of this department or an admin can do this');
  }
}

// Throws unless the ticket is open or in progress.
export function assertTicketOpen(ticket) {
  if (!OPEN_TICKET_STATUSES.includes(ticket.status)) {
    throw new WorkflowError('ticket_not_open', `a ${ticket.status} ticket accepts comments only`);
  }
}

// Throws if the ticket is closed or merged.
export function assertTicketWorkable(ticket) {
  if (ticket.status === 'closed' || ticket.status === 'merged') {
    throw new WorkflowError('ticket_not_open', `a ${ticket.status} ticket accepts comments only`);
  }
}
