// Multinomial Naive Bayes with Laplace smoothing, for department suggestion.

// Learns class priors and term counts from labelled examples.
export function trainNaiveBayes(examples, { alpha = 1 } = {}) {
  const vocabulary = new Set();
  const byClass = new Map();

  for (const { features, label } of examples) {
    if (!byClass.has(label)) byClass.set(label, { docs: 0, total: 0, counts: {} });
    const entry = byClass.get(label);

    entry.docs += 1;
    for (const term of features) {
      entry.counts[term] = (entry.counts[term] ?? 0) + 1;
      entry.total += 1;
      vocabulary.add(term);
    }
  }

  const classes = {};
  for (const [label, entry] of byClass) {
    classes[label] = {
      logPrior: Math.log(entry.docs / examples.length),
      total: entry.total,
      counts: entry.counts,
    };
  }

  return { alpha, vocabularySize: vocabulary.size, classes };
}

// Scores each class; returns them best first with probabilities.
export function predictDepartment(model, features) {
  const labels = Object.keys(model.classes);
  if (labels.length === 0) return [];

  const counts = new Map();
  for (const term of features) counts.set(term, (counts.get(term) ?? 0) + 1);

  const scored = labels.map((label) => {
    const cls = model.classes[label];
    const denominator = cls.total + model.alpha * model.vocabularySize;
    let score = cls.logPrior;

    for (const [term, n] of counts) {
      if (!hasAnyClassSeen(model, term)) continue;
      score += n * Math.log(((cls.counts[term] ?? 0) + model.alpha) / denominator);
    }

    return { label, score };
  });

  const max = Math.max(...scored.map((s) => s.score));
  const sum = scored.reduce((acc, s) => acc + Math.exp(s.score - max), 0);

  return scored
    .map((s) => ({ ...s, probability: Math.exp(s.score - max) / sum }))
    .sort((a, b) => b.score - a.score || (a.label < b.label ? -1 : 1));
}

// True if any class saw the term in training.
function hasAnyClassSeen(model, term) {
  return Object.values(model.classes).some((cls) => Object.hasOwn(cls.counts, term));
}
