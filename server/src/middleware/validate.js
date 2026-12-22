// Request value checks; each throws a 400 HttpError when invalid.

import { HttpError } from './http-error.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Builds a 400 error.
const bad = (message) => new HttpError(400, message);

// Requires a UUID string.
export function uuid(value, name) {
  if (typeof value !== 'string' || !UUID.test(value)) throw bad(`${name} must be a UUID`);
  return value.toLowerCase();
}

// Requires a trimmed string within the length limits.
export function text(value, name, { max = 5000, min = 1 } = {}) {
  if (typeof value !== 'string') throw bad(`${name} must be a string`);
  const trimmed = value.trim();
  if (trimmed.length < min || trimmed.length > max) {
    throw bad(`${name} must be ${min} to ${max} characters`);
  }
  return trimmed;
}

// Requires a value from the allowed list.
export function oneOf(value, name, allowed) {
  if (!allowed.includes(value)) throw bad(`${name} must be one of ${allowed.join(', ')}`);
  return value;
}

// Requires a finite number within the range.
export function number(value, name, { min = -Infinity, max = Infinity, integer = false } = {}) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
    throw bad(`${name} must be a number from ${min} to ${max}`);
  }
  if (integer && !Number.isInteger(value)) throw bad(`${name} must be an integer`);
  return value;
}

// Requires the JSON body to be an object.
export function body(request) {
  if (request.body === null || typeof request.body !== 'object' || Array.isArray(request.body)) {
    throw bad('a JSON object body is required');
  }
  return request.body;
}
