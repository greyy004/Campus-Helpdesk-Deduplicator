// HTTP errors and the central error handler.

import { WorkflowError } from '../modules/tickets/tickets.rules.js';

// An error that carries an HTTP status.
export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
  }
}

// HTTP status for each WorkflowError code.
const WORKFLOW_STATUS = {
  forbidden: 403,
  not_found: 404,
  unknown_user: 404,
  conflict: 409,
  illegal_transition: 409,
  ticket_not_open: 409,
  no_change: 409,
  not_graded: 409,
};

// HTTP status for common PostgreSQL error codes.
const PG_STATUS = { '23505': 409, '23503': 400, '23514': 400, '22P02': 400 };

// Answers 404 for unknown routes.
export function notFound(_request, response) {
  response.status(404).json({ error: 'not_found', message: 'route not found' });
}

// Turns any error into a JSON response; unexpected errors become a generic 500.
export function errorHandler(error, _request, response, _next) {
  if (error instanceof HttpError) {
    return response.status(error.status).json({ error: 'http_error', message: error.message });
  }

  if (error instanceof WorkflowError) {
    const status = WORKFLOW_STATUS[error.code] ?? 400;
    return response.status(status).json({ error: error.code, message: error.message });
  }

  if (error.type === 'entity.parse.failed' || error.type === 'entity.too.large') {
    return response.status(400).json({ error: 'bad_json', message: 'invalid JSON body' });
  }

  if (PG_STATUS[error.code]) {
    const message = error.code === '23505' ? 'that record already exists' : 'invalid reference or value';
    return response.status(PG_STATUS[error.code]).json({ error: 'database_constraint', message });
  }

  console.error(error);
  return response.status(500).json({ error: 'internal_error', message: 'something went wrong' });
}
