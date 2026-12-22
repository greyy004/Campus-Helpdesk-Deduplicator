// Report routes.

import { Router } from 'express';
import { authenticate, requireStaff } from '../../middleware/auth.js';
import { body, oneOf, text, uuid } from '../../middleware/validate.js';
import { VERDICTS } from '../tickets/tickets.rules.js';
import { recordVerdict, rejectReport, withdrawReport } from '../tickets/tickets.service.js';
import { listReportsByReporter } from './reports.model.js';
import { submitReport, suggestDuplicates } from './submit-report.service.js';

// Validates the title, description, and category from the request.
function readDraft(request) {
  const input = body(request);

  return {
    categoryId: uuid(input.categoryId, 'categoryId'),
    title: text(input.title, 'title', { max: 200 }),
    description: text(input.description, 'description', { max: 5000 }),
  };
}

// Builds the reports router.
export function reportRoutes({ pool, secret }) {
  const router = Router();
  const signedIn = authenticate({ pool, secret });

  // Suggests matching tickets for a draft.
  router.post('/reports/suggestions', signedIn, async (request, response) => {
    response.json({ suggestions: await suggestDuplicates(pool, readDraft(request)) });
  });

  // Submits a report.
  router.post('/reports', signedIn, async (request, response) => {
    const result = await submitReport(pool, { ...readDraft(request), reporterUserId: request.user.id });

    response.status(201).json({
      report: result.report,
      ticket: { id: result.ticket.id, title: result.ticket.title, status: result.ticket.status },
      placement: {
        attached: result.match.ticketId !== null,
        similarityScore: result.match.score,
      },
      urgency: result.urgency,
    });
  });

  // Lists the caller's reports.
  router.get('/reports/me', signedIn, async (request, response) => {
    response.json({ reports: await listReportsByReporter(pool, request.user.id) });
  });

  // Withdraws a report.
  router.post('/reports/:reportId/withdraw', signedIn, async (request, response) => {
    const event = await withdrawReport(pool, {
      reportId: uuid(request.params.reportId, 'reportId'),
      userId: request.user.id,
    });
    response.json({ event });
  });

  // Staff move a report to another ticket.
  router.post('/reports/:reportId/reject', signedIn, requireStaff, async (request, response) => {
    const event = await rejectReport(pool, {
      reportId: uuid(request.params.reportId, 'reportId'),
      userId: request.user.id,
      toTicketId: uuid(body(request).toTicketId, 'toTicketId'),
    });
    response.json({ event });
  });

  // Staff grade the algorithm's placement.
  router.post('/reports/:reportId/verdict', signedIn, requireStaff, async (request, response) => {
    const event = await recordVerdict(pool, {
      reportId: uuid(request.params.reportId, 'reportId'),
      userId: request.user.id,
      verdict: oneOf(body(request).verdict, 'verdict', VERDICTS),
    });
    response.status(201).json({ event });
  });

  return router;
}
