// Unit tests for leader clustering.

import { expect, test } from '@jest/globals';
import {
  assignToLeader, centroidOf, eligibleCandidates, updateCentroid,
} from '../src/algorithms/clustering/leader.js';

const now = new Date('2026-01-31T00:00:00Z').getTime();
const t = (id, over = {}) => ({
  id, status: 'open', categoryId: 'net', createdAt: '2026-01-30T00:00:00Z', centroid: { a: 1 }, ...over,
});

test('eligibility: open, same category, inside the window', () => {
  const tickets = [
    t('ok'),
    t('closed', { status: 'closed' }),
    t('merged', { status: 'merged' }),
    t('other', { categoryId: 'power' }),
    t('old', { createdAt: '2025-11-01T00:00:00Z' }),
    t('progress', { status: 'in_progress' }),
  ];
  expect(eligibleCandidates(tickets, { categoryId: 'net', now }).map((x) => x.id)).toEqual(['ok', 'progress']);
});

test('assigns to the best ticket at or above the threshold', () => {
  const candidates = [t('low', { centroid: { a: 1, b: 5 } }), t('high', { centroid: { a: 1 } })];
  expect(assignToLeader({ a: 1 }, candidates, { threshold: 0.65 })).toEqual({ ticketId: 'high', score: 1 });
});

test('below the threshold opens a new ticket and still reports the best score', () => {
  const result = assignToLeader({ a: 1 }, [t('x', { centroid: { b: 1 } })], { threshold: 0.65 });
  expect(result.ticketId).toBeNull();
  expect(result.score).toBe(0);
  expect(assignToLeader({ a: 1 }, [], {})).toEqual({ ticketId: null, score: 0 });
});

test('ties go to the older ticket, then the smaller id', () => {
  const a = t('b', { createdAt: '2026-01-29T00:00:00Z' });
  const b = t('a', { createdAt: '2026-01-30T00:00:00Z' });
  expect(assignToLeader({ a: 1 }, [b, a], { threshold: 0.5 }).ticketId).toBe('b');
  expect(assignToLeader({ a: 1 }, [t('z'), t('m')], { threshold: 0.5 }).ticketId).toBe('m');
});

test('centroid update is the running mean', () => {
  expect(updateCentroid({ a: 2 }, 1, { a: 4, b: 2 })).toEqual({ a: 3, b: 1 });
  expect(centroidOf([{ a: 2 }, { a: 4 }, { a: 6 }])).toEqual({ a: 4 });
});
