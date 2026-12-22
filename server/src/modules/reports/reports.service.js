// Files a report with the placement the algorithm chose.

import { withTransaction } from '../../db/transaction.js';
import * as tickets from '../tickets/tickets.model.js';
import { OPEN_TICKET_STATUSES, WorkflowError } from '../tickets/tickets.rules.js';
import { insertReport } from './reports.model.js';

// Attaches to an existing ticket, opens a new one, or places by hand (manual).
export function fileReport(
  pool,
  { reporterUserId, categoryId, title, description, urgencyScore = 0, departmentSuggestionId = null },
  { ticketId = null, similarityScore = null, manual = false, centroidVector = {} } = {},
) {
  return withTransaction(pool, async (db) => {
    let ticket;

    if (ticketId) {
      if (!manual && similarityScore === null) {
        throw new WorkflowError('bad_placement', 'an attached placement needs a similarityScore');
      }
      const locked = await tickets.lockTickets(db, [ticketId]);
      ticket = locked.get(ticketId);
      if (!ticket) throw new WorkflowError('not_found', 'ticket not found');
      if (!OPEN_TICKET_STATUSES.includes(ticket.status) || ticket.category_id !== categoryId) {
        throw new WorkflowError('bad_placement', 'a report joins an open ticket of its own category');
      }
    } else {
      if (similarityScore !== null) {
        throw new WorkflowError('bad_placement', 'a new ticket has no similarityScore');
      }
      ticket = await tickets.createTicket(db, { categoryId, title, centroidVector });
    }

    const report = await insertReport(db, {
      masterTicketId: ticket.id,
      autoMasterTicketId: manual ? null : ticket.id,
      reporterUserId,
      categoryId,
      title,
      description,
      similarityScore: manual ? null : similarityScore,
      departmentSuggestionId,
      urgencyScore,
    });

    return { ticket, report };
  });
}
