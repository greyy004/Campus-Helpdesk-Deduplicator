// Runs the algorithms on the hand-written dataset and writes docs/evaluation-results.md.

import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { predictDepartment, trainNaiveBayes } from '../src/algorithms/classification/naive-bayes.js';
import { DEFAULTS, assignToLeader, updateCentroid } from '../src/algorithms/clustering/leader.js';
import { DEFAULT_URGENCY_LEXICON, keywordUrgency } from '../src/algorithms/priority/priority.js';
import { addDocument, emptyModel, vectorize } from '../src/algorithms/similarity/tfidf.js';
import { DEFAULT_STOPWORDS, extractFeatures, tokenize } from '../src/algorithms/text/text.js';
import { computeMetrics } from '../src/modules/evaluation/evaluation.metrics.js';
import { buildReports } from './dataset.js';

const DEFAULT_THRESHOLD = DEFAULTS.threshold;
const reports = buildReports();

// Percentage text, or "n/a".
const pct = (value) => (value === null ? 'n/a' : `${(value * 100).toFixed(1)}%`);

// Markdown table from a header row and body rows.
const table = (header, rows) =>
  [`| ${header.join(' | ')} |`, `|${header.map(() => '---').join('|')}|`, ...rows.map((r) => `| ${r.join(' | ')} |`)].join('\n');

// Features of one report, keeping only the chosen feature kinds.
function featuresOf(report, { kinds, stopwords }) {
  return extractFeatures(report.title, report.description, { stopwords }).filter((f) => kinds.includes(f[0]));
}

// Replays the reports in arrival order, as the submit pipeline would, and grades each placement.
function simulate({ threshold = DEFAULT_THRESHOLD, kinds = ['w', 'b', 'c'], stopwords = DEFAULT_STOPWORDS } = {}) {
  let tfidf = emptyModel();
  const tickets = [];
  const seenIncidents = new Set();
  const counts = { tp: 0, fp: 0, tn: 0, fn: 0 };
  const scores = { duplicate: [], fresh: [] };

  reports.forEach((report, index) => {
    const features = featuresOf(report, { kinds, stopwords });
    const vector = vectorize(features, tfidf);
    const candidates = tickets.filter((t) => t.category === report.category);
    const match = assignToLeader(vector, candidates, { threshold });
    const hasEarlierDuplicate = seenIncidents.has(report.incidentId);

    (hasEarlierDuplicate ? scores.duplicate : scores.fresh).push(match.score);

    if (match.ticketId !== null) {
      const ticket = tickets.find((t) => t.id === match.ticketId);
      counts[ticket.incidentId === report.incidentId ? 'tp' : 'fp'] += 1;
      ticket.centroid = updateCentroid(ticket.centroid, ticket.count, vector);
      ticket.count += 1;
    } else {
      counts[hasEarlierDuplicate ? 'fn' : 'tn'] += 1;
      tickets.push({
        id: `t${tickets.length}`, createdAt: index, category: report.category,
        incidentId: report.incidentId, centroid: vector, count: 1,
      });
    }

    seenIncidents.add(report.incidentId);
    tfidf = addDocument(tfidf, features);
  });

  return { ...computeMetrics(counts), counts, tickets: tickets.length, scores };
}

// Mean of a list of numbers.
const mean = (xs) => (xs.length === 0 ? 0 : xs.reduce((a, b) => a + b, 0) / xs.length);

// Threshold with the best F1, preferring the higher threshold on ties.
function sweep(options) {
  const rows = [];
  for (let t = 0.2; t <= 0.9001; t += 0.05) rows.push({ threshold: Number(t.toFixed(2)), ...simulate({ ...options, threshold: t }) });
  const best = rows.reduce((a, b) => ((b.f1 ?? 0) >= (a.f1 ?? 0) ? b : a));
  return { rows, best };
}

// Five-fold cross validation of the department classifier against a majority-class baseline.
function departmentExperiment(minConfidence = 0.5) {
  const examples = reports.map((r) => ({ label: r.department, features: featuresOf(r, { kinds: ['w', 'b', 'c'], stopwords: DEFAULT_STOPWORDS }) }));
  let correct = 0;
  let suggested = 0;
  let suggestedCorrect = 0;
  let baselineCorrect = 0;

  examples.forEach((example, i) => {
    const train = examples.filter((_, j) => j % 5 !== i % 5);
    const model = trainNaiveBayes(train);
    const [top] = predictDepartment(model, example.features);
    const majority = Object.entries(train.reduce((acc, e) => ({ ...acc, [e.label]: (acc[e.label] ?? 0) + 1 }), {})).sort((a, b) => b[1] - a[1])[0][0];

    if (top.label === example.label) correct += 1;
    if (top.probability >= minConfidence) {
      suggested += 1;
      if (top.label === example.label) suggestedCorrect += 1;
    }
    if (majority === example.label) baselineCorrect += 1;
  });

  return {
    accuracy: correct / examples.length,
    baseline: baselineCorrect / examples.length,
    coverage: suggested / examples.length,
    suggestedAccuracy: suggested === 0 ? null : suggestedCorrect / suggested,
  };
}

// Precision and recall of the urgency keywords against the hand-labelled urgent reports.
function urgencyExperiment(cutoff = 0.7) {
  const counts = { tp: 0, fp: 0, tn: 0, fn: 0 };
  for (const r of reports) {
    const flagged = keywordUrgency(tokenize(`${r.title} ${r.description}`), DEFAULT_URGENCY_LEXICON).score >= cutoff;
    counts[flagged ? (r.urgent ? 'tp' : 'fp') : (r.urgent ? 'fn' : 'tn')] += 1;
  }
  return computeMetrics(counts);
}

const base = simulate();
const sweepAll = sweep({});
const variants = [
  ['Words only', { kinds: ['w'] }],
  ['Words + bigrams', { kinds: ['w', 'b'] }],
  ['Words + char trigrams', { kinds: ['w', 'c'] }],
  ['All three (default)', { kinds: ['w', 'b', 'c'] }],
  ['All three, no stopword removal', { kinds: ['w', 'b', 'c'], stopwords: new Set() }],
].map(([name, options]) => ({ name, at: simulate(options), best: sweep(options).best }));
const department = departmentExperiment();
const urgency = urgencyExperiment();
const incidents = new Set(reports.map((r) => r.incidentId)).size;

const markdown = `# Evaluation results

Generated by \`npm run eval\` in \`server/\` from the hand-written dataset in \`server/eval/dataset.js\`. The run is deterministic.

## Dataset

- ${reports.length} reports in ${incidents} real incidents, in a fixed pseudo-random arrival order.
- ${reports.length - 22} reports belong to 20 duplicate groups of 3 to 5 reports. 22 more are single reports that should open their own tickets.
- Some groups are deliberately confusable, for example the projector in room 201 and the projector in room 305, or slow wifi in hostel block B and no wifi in the library.
- Reports are only compared inside their category, as in the application.

## How placements are graded

Each report is replayed in arrival order like the submit pipeline: TF-IDF vector, nearest open ticket in the same category, attach when the score reaches the threshold, otherwise open a new ticket. The grade matches the staff verdict rules in the application:

- Attached to a ticket of the same incident: true positive. Attached to a different incident: false positive.
- Opened a new ticket with no earlier report of that incident: true negative. Opened a new ticket although an earlier report of the incident existed: false negative.

## Result at the default settings

Threshold ${DEFAULT_THRESHOLD}, all three feature types.

${table(['Precision', 'Recall', 'F1', 'TP', 'FP', 'TN', 'FN', 'Tickets opened'], [[pct(base.precision), pct(base.recall), pct(base.f1), base.counts.tp, base.counts.fp, base.counts.tn, base.counts.fn, base.tickets]])}

There are ${incidents} real incidents, so a perfect run opens ${incidents} tickets.

## Threshold sweep

${table(['Threshold', 'Precision', 'Recall', 'F1', 'Tickets opened'], sweepAll.rows.map((r) => [r.threshold.toFixed(2) + (r.threshold === sweepAll.best.threshold ? ' (best F1)' : ''), pct(r.precision), pct(r.recall), pct(r.f1), r.tickets]))}

A low threshold merges unrelated reports (precision falls). A high one splits real duplicates (recall falls). Best F1 is at ${sweepAll.best.threshold.toFixed(2)}. The application default is ${DEFAULT_THRESHOLD}, which keeps precision above 90% while recovering most duplicates; the old default of 0.65 attached almost nothing.

Best similarity score of each report to an open ticket in its category, at the default threshold:

${table(['Report type', 'Reports', 'Mean best score'], [['Has an earlier duplicate', base.scores.duplicate.length, mean(base.scores.duplicate).toFixed(3)], ['First report of its incident', base.scores.fresh.length, mean(base.scores.fresh).toFixed(3)]])}

## Feature ablation

${table(['Features', `P / R / F1 at ${DEFAULT_THRESHOLD}`, 'Best threshold', 'P / R / F1 at best'], variants.map((v) => [v.name, `${pct(v.at.precision)} / ${pct(v.at.recall)} / ${pct(v.at.f1)}`, v.best.threshold.toFixed(2), `${pct(v.best.precision)} / ${pct(v.best.recall)} / ${pct(v.best.f1)}`]))}

## Department suggestion

Naive Bayes, five-fold cross validation over all ${reports.length} reports, compared with always predicting the most common department.

${table(['Naive Bayes accuracy', 'Majority baseline', 'Suggested at confidence 0.5', 'Accuracy when suggested'], [[pct(department.accuracy), pct(department.baseline), pct(department.coverage), pct(department.suggestedAccuracy)]])}

## Urgency keywords

A report counts as flagged when its keyword urgency is at least 0.7, compared with the ${reports.filter((r) => r.urgent).length} reports hand-labelled urgent.

${table(['Precision', 'Recall', 'F1'], [[pct(urgency.precision), pct(urgency.recall), pct(urgency.f1)]])}

## Limits

- The dataset is small and hand-written by the developers, so scores show the method works and how the settings behave, not how it performs on real campus traffic.
- The same data is used to choose and to report the best threshold, so best-threshold numbers are optimistic.
- Arrival order is shuffled but fixed; a different order would change the numbers slightly.
`;

await writeFile(path.join(path.dirname(fileURLToPath(import.meta.url)), '../../docs/evaluation-results.md'), markdown);
console.log(markdown);
