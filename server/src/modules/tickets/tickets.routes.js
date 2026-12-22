// Ticket routes.

import { Router } from 'express';
import { rankTickets } from '../../algorithms/priority/priority.js';
import { authenticate, requireStaff } from '../../middleware/auth.js';
import { HttpError } from '../../middleware/http-error.js';
import { body, oneOf, text, uuid } from '../../middleware/validate.js';
import { currentModelState } from '../model-state/model-state.model.js';
import {
  findTicket, listEvents, listPriorityInputs, listTicketReports, userHasReportInTicket,
} from './tickets.model.js';
import { URGENCY_LEVELS } from './tickets.rules.js';
import {
  addComment, changeTicketStatus, mergeTickets, setTicketDepartment, setTicketUrgency,
} from './tickets.service.js';

const STATUS_TARGETS = ['open', 'in_progress', 'resolved', 'closed'];

// Builds the tickets router.
export function ticketRoutes({ pool, secret }) {
  const router = Router();
  const signedIn = authenticate({ pool, secret });
  const ticketId = (request) => uuid(request.params.ticketId, 'ticketId');

  // Prioritized queue; staff see their department's tickets.
  router.get('/tickets', signedIn, requireStaff, async (request, response) => {
    const departmentId = request.user.role === 'staff' ? request.user.department_id : null;
    const rows = await listPriorityInputs(pool, { departmentId });
    const priority = (await currentModelState(pool, 'settings'))?.data?.priority ?? {};
    const ranked = rankTickets(rows, Date.now(), priority);

    response.json({
      tickets: ranked.map(({ ticket, score, signals, urgencySource }) => ({
        id: ticket.master_ticket_id,
        title: ticket.title,
        status: ticket.status,
        departmentId: ticket.department_id,
        staffUrgency: ticket.staff_urgency,
        reportCount: Number(ticket.report_count),
        uniqueReporters: Number(ticket.unique_reporters),
        priorityScore: Math.round(score * 10) / 10,
        signals,
        urgencySource,
      })),
    });
  });

  // Ticket with its reports and events.
  router.get('/tickets/:ticketId', signedIn, requireStaff, async (request, response) => {
    const id = ticketId(request);
    const ticket = await findTicket(pool, id);
    if (!ticket) throw new HttpError(404, 'ticket not found');

    response.json({
      ticket,
      reports: await listTicketReports(pool, id),
      events: await listEvents(pool, id),
    });
  });

  // Assigns a department.
  router.patch('/tickets/:ticketId/department', signedIn, requireStaff, async (request, response) => {
    const event = await setTicketDepartment(pool, {
      ticketId: ticketId(request),
      userId: request.user.id,
      departmentId: uuid(body(request).departmentId, 'departmentId'),
    });
    response.json({ event });
  });

  // Sets staff urgency.
  router.patch('/tickets/:ticketId/urgency', signedIn, requireStaff, async (request, response) => {
    const event = await setTicketUrgency(pool, {
      ticketId: ticketId(request),
      userId: request.user.id,
      urgency: oneOf(body(request).urgency, 'urgency', URGENCY_LEVELS),
    });
    response.json({ event });
  });

  // Changes ticket status.
  router.patch('/tickets/:ticketId/status', signedIn, requireStaff, async (request, response) => {
    const event = await changeTicketStatus(pool, {
      ticketId: ticketId(request),
      userId: request.user.id,
      to: oneOf(body(request).to, 'to', STATUS_TARGETS),
    });
    response.json({ event });
  });

  // Merges this ticket into another.
  router.post('/tickets/:ticketId/merge', signedIn, requireStaff, async (request, response) => {
    const event = await mergeTickets(pool, {
      sourceTicketId: ticketId(request),
      targetTicketId: uuid(body(request).targetTicketId, 'targetTicketId'),
      userId: request.user.id,
    });
    response.json({ event });
  });

  // Adds a comment; reporters only on tickets they reported to.
  router.post('/tickets/:ticketId/comments', signedIn, async (request, response) => {
    const id = ticketId(request);
    const input = body(request);
    const isStaff = request.user.role === 'staff' || request.user.role === 'admin';

    if (!isStaff && !(await userHasReportInTicket(pool, request.user.id, id))) {
      throw new HttpError(403, 'you can only comment on tickets you reported to');
    }

    const event = await addComment(pool, {
      ticketId: id,
      userId: request.user.id,
      body: text(input.body, 'body', { max: 2000 }),
      reportId: input.reportId === undefined ? null : uuid(input.reportId, 'reportId'),
    });
    response.status(201).json({ event });
  });

  return router;
}
