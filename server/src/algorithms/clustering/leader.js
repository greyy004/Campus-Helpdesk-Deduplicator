// Leader clustering: a report joins the closest ticket or starts a new one.

import { cosineSimilarity } from '../similarity/tfidf.js';

// Default threshold and time window.
export const DEFAULTS = {
  threshold: 0.65,
  windowDays: 30,
};

const DAY_MS = 24 * 60 * 60 * 1000;

// Keeps open tickets of the same category inside the time window.
export function eligibleCandidates(tickets, { categoryId, now, windowDays = DEFAULTS.windowDays }) {
  return tickets.filter(
    (t) =>
      (t.status === 'open' || t.status === 'in_progress') &&
      t.categoryId === categoryId &&
      now - new Date(t.createdAt).getTime() <= windowDays * DAY_MS,
  );
}

// Best ticket at or above the threshold, else ticketId null.
export function assignToLeader(vector, candidates, { threshold = DEFAULTS.threshold } = {}) {
  let best = null;

  for (const candidate of candidates) {
    const score = cosineSimilarity(vector, candidate.centroid);
    const better =
      best === null ||
      score > best.score ||
      (score === best.score &&
        (new Date(candidate.createdAt) < new Date(best.createdAt) ||
          (new Date(candidate.createdAt).getTime() === new Date(best.createdAt).getTime() &&
            candidate.id < best.id)));

    if (better) best = { id: candidate.id, createdAt: candidate.createdAt, score };
  }

  if (best !== null && best.score >= threshold) {
    return { ticketId: best.id, score: best.score };
  }

  return { ticketId: null, score: best?.score ?? 0 };
}

// Running mean: (count * centroid + vector) / (count + 1).
export function updateCentroid(centroid, oldCount, vector) {
  const next = {};

  for (const term of new Set([...Object.keys(centroid), ...Object.keys(vector)])) {
    next[term] = ((centroid[term] ?? 0) * oldCount + (vector[term] ?? 0)) / (oldCount + 1);
  }

  return next;
}

// Centroid of a list of vectors.
export function centroidOf(vectors) {
  return vectors.reduce((centroid, vector, i) => updateCentroid(centroid, i, vector), {});
}
