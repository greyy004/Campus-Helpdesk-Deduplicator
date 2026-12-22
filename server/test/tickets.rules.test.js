// Unit tests for workflow rules and precision/recall maths.

import { expect, test } from '@jest/globals';
import {
  canChangeTicketStatus,
  canStaffActOnTicket,
} from '../src/modules/tickets/tickets.rules.js';
import { computeMetrics } from '../src/modules/evaluation/evaluation.metrics.js';

test('ticket status moves one step forward, with two steps back', () => {
  expect(canChangeTicketStatus('open', 'in_progress')).toBe(true);
  expect(canChangeTicketStatus('in_progress', 'open')).toBe(true);
  expect(canChangeTicketStatus('resolved', 'in_progress')).toBe(true);
  expect(canChangeTicketStatus('resolved', 'closed')).toBe(true);
  expect(canChangeTicketStatus('open', 'closed')).toBe(false);
  expect(canChangeTicketStatus('closed', 'open')).toBe(false);
  expect(canChangeTicketStatus('merged', 'open')).toBe(false);
});

test('staff act on their own department or unassigned tickets; admins on any', () => {
  const staff = { role: 'staff', department_id: 'd1' };
  expect(canStaffActOnTicket(staff, { department_id: 'd1' })).toBe(true);
  expect(canStaffActOnTicket(staff, { department_id: null })).toBe(true);
  expect(canStaffActOnTicket(staff, { department_id: 'd2' })).toBe(false);
  expect(canStaffActOnTicket({ role: 'admin', department_id: null }, { department_id: 'd2' })).toBe(true);
  expect(canStaffActOnTicket({ role: 'student', department_id: null }, { department_id: null })).toBe(false);
});

test('precision and recall come from verdict counts', () => {
  const m = computeMetrics({ tp: 6, fp: 2, tn: 10, fn: 3 });
  expect(m.precision).toBeCloseTo(0.75);
  expect(m.recall).toBeCloseTo(6 / 9);
  expect(m.reviewed).toBe(21);
  expect(m.f1).toBeCloseTo((2 * 0.75 * (6 / 9)) / (0.75 + 6 / 9));
});

test('a ratio with no denominator is null, not 0', () => {
  const m = computeMetrics({ tp: 0, fp: 0, tn: 4, fn: 0 });
  expect(m.precision).toBeNull();
  expect(m.recall).toBeNull();
  expect(m.f1).toBeNull();
});
