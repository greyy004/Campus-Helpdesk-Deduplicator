// Submit pipeline: text, TF-IDF, clustering, department, urgency, then file the report.

import { extractFeatures, tokenize } from '../../algorithms/text/text.js';
import { addDocument, emptyModel, vectorize } from '../../algorithms/similarity/tfidf.js';
import {
  DEFAULTS as CLUSTER_DEFAULTS,
  assignToLeader,
  eligibleCandidates,
  updateCentroid,
} from '../../algorithms/clustering/leader.js';
import { predictDepartment } from '../../algorithms/classification/naive-bayes.js';
import { DEFAULT_URGENCY_LEXICON, keywordUrgency } from '../../algorithms/priority/priority.js';
import { currentModelState, saveModelState } from '../model-state/model-state.model.js';
import { listCandidateTickets, setCentroid } from '../tickets/tickets.model.js';
import { fileReport } from './reports.service.js';
import { cosineSimilarity } from '../../algorithms/similarity/tfidf.js';

// Places and files a report, then updates the centroid and TF-IDF statistics.
export async function submitReport(
  pool,
  { reporterUserId, categoryId, title, description },
  { now = Date.now() } = {},
) {
  const settings = (await currentModelState(pool, 'settings'))?.data ?? {};
  const tfidf = (await currentModelState(pool, 'tfidf'))?.data ?? emptyModel();
  const classifier = (await currentModelState(pool, 'classifier'))?.data ?? null;

  const features = extractFeatures(title, description);
  const vector = vectorize(features, tfidf);

  const candidates = eligibleCandidates(await listCandidateTickets(pool, categoryId), {
    categoryId,
    now,
    windowDays: settings.windowDays ?? CLUSTER_DEFAULTS.windowDays,
  });
  const match = assignToLeader(vector, candidates, {
    threshold: settings.threshold ?? CLUSTER_DEFAULTS.threshold,
  });

  let departmentSuggestionId = null;
  let departmentConfidence = null;
  if (classifier) {
    const [top] = predictDepartment(classifier, features);
    if (top && top.probability >= (settings.minDepartmentConfidence ?? 0.5)) {
      departmentSuggestionId = top.label;
      departmentConfidence = top.probability;
    }
  }

  const urgency = keywordUrgency(
    tokenize(`${title} ${description}`),
    settings.urgencyLexicon ?? DEFAULT_URGENCY_LEXICON,
  );

  const placement =
    match.ticketId === null
      ? { centroidVector: vector }
      : { ticketId: match.ticketId, similarityScore: match.score };
  const filed = await fileReport(
    pool,
    {
      reporterUserId,
      categoryId,
      title,
      description,
      urgencyScore: urgency.score,
      departmentSuggestionId,
    },
    placement,
  );

  if (match.ticketId !== null) {
    const leader = candidates.find((c) => c.id === match.ticketId);
    await setCentroid(pool, match.ticketId, updateCentroid(leader.centroid, leader.reportCount, vector));
  }
  await saveModelState(pool, { key: 'tfidf', data: addDocument(tfidf, features) });

  return {
    ...filed,
    match,
    departmentConfidence,
    urgency: { score: urgency.score, source: urgency.source, terms: urgency.terms },
  };
}

// Read-only: best matching open tickets for a draft report.
export async function suggestDuplicates(
  pool,
  { categoryId, title, description },
  { now = Date.now(), limit = 3 } = {},
) {
  const settings = (await currentModelState(pool, 'settings'))?.data ?? {};
  const tfidf = (await currentModelState(pool, 'tfidf'))?.data ?? emptyModel();
  const vector = vectorize(extractFeatures(title, description), tfidf);
  const threshold = settings.threshold ?? CLUSTER_DEFAULTS.threshold;

  const candidates = eligibleCandidates(await listCandidateTickets(pool, categoryId), {
    categoryId,
    now,
    windowDays: settings.windowDays ?? CLUSTER_DEFAULTS.windowDays,
  });

  return candidates
    .map((c) => ({
      ticketId: c.id,
      title: c.title,
      reportCount: c.reportCount,
      score: cosineSimilarity(vector, c.centroid),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((match) => ({ ...match, likelyDuplicate: match.score >= threshold }));
}
