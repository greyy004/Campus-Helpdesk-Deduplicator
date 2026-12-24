// Unit tests for urgency and priority ranking.

import { expect, test } from '@jest/globals';
import { tokenize } from '../src/algorithms/text/text.js';
import {
  effectiveUrgency, keywordUrgency, priorityScore, rankTickets,
} from '../src/algorithms/priority/priority.js';

const now = new Date('2026-02-01T12:00:00Z').getTime();
const ticket = (id, over = {}) => ({
  master_ticket_id: id, status: 'open', created_at: '2026-02-01T00:00:00Z',
  last_report_at: '2026-02-01T11:00:00Z', report_count: 2, unique_reporters: 2,
  max_urgency: 0, staff_urgency: null, ...over,
});

test('keyword urgency combines matched terms and reports its source', () => {
  const hit = keywordUrgency(tokenize('Smoke and a gas leak in the lab'));
  expect(hit.score).toBe(1);
  expect(hit.source).toBe('keywords');
  expect(hit.terms).toEqual(expect.arrayContaining(['smoke', 'gas', 'leak']));
  expect(keywordUrgency(tokenize('please fix the printer')).source).toBe('default');
});

test('short keys match whole words and harm words are included', () => {
  expect(keywordUrgency(tokenize('The firewall blocks a site')).source).toBe('default');
  expect(keywordUrgency(tokenize('Gasket worn on the lab tap')).source).toBe('default');
  expect(keywordUrgency(tokenize('Slippery floor near the canteen')).score).toBeGreaterThanOrEqual(0.7);
  expect(keywordUrgency(tokenize('Student fainted in the lecture hall')).score).toBeGreaterThanOrEqual(0.7);
});

test('weak urgency words add up but never pass 1', () => {
  const weak = keywordUrgency(tokenize('The lift is stuck, please fix it urgently')).score;
  expect(keywordUrgency(tokenize('The lift is stuck')).score).toBeLessThan(0.7);
  expect(weak).toBeGreaterThanOrEqual(0.7);
  expect(keywordUrgency(tokenize('fire smoke flood emergency')).score).toBeLessThanOrEqual(1);
});

test('staff urgency beats keyword urgency', () => {
  expect(effectiveUrgency({ staffUrgency: 'normal', maxReportUrgency: 0.9 })).toEqual({ value: 0.2, source: 'staff' });
  expect(effectiveUrgency({ staffUrgency: null, maxReportUrgency: 0.9 }).source).toBe('keywords');
  expect(effectiveUrgency({ staffUrgency: null, maxReportUrgency: 0 }).source).toBe('default');
});

test('more reporters and higher urgency raise the score', () => {
  const base = priorityScore(ticket('a'), now).score;
  expect(priorityScore(ticket('b', { unique_reporters: 5 }), now).score).toBeGreaterThan(base);
  expect(priorityScore(ticket('c', { max_urgency: 1 }), now).score).toBeGreaterThan(base);
});

test('a quiet ticket decays', () => {
  const fresh = priorityScore(ticket('a'), now).score;
  const stale = priorityScore(ticket('b', { last_report_at: '2026-01-29T00:00:00Z' }), now).score;
  expect(stale).toBeLessThan(fresh);
});

test('a staff-confirmed critical ticket never falls below the floor', () => {
  const quiet = ticket('a', { staff_urgency: 'critical', unique_reporters: 0, report_count: 0,
    last_report_at: '2025-01-01T00:00:00Z' });
  expect(priorityScore(quiet, now).score).toBeGreaterThanOrEqual(80);
});

test('scores stay within 0 to 100', () => {
  const max = ticket('a', { unique_reporters: 99, report_count: 999, max_urgency: 1, staff_urgency: 'critical' });
  const { score } = priorityScore(max, now);
  expect(score).toBeLessThanOrEqual(100);
  expect(score).toBeGreaterThan(0);
});

test('ranking excludes inactive tickets and breaks ties by age then id', () => {
  const ranked = rankTickets([
    ticket('b'), ticket('a'), ticket('x', { status: 'closed' }),
    ticket('old', { created_at: '2026-01-31T00:00:00Z' }),
  ], now);
  expect(ranked.map((r) => r.ticket.master_ticket_id)).not.toContain('x');
  const sameScore = rankTickets([ticket('b'), ticket('a')], now).map((r) => r.ticket.master_ticket_id);
  expect(sameScore).toEqual(['a', 'b']);
});
