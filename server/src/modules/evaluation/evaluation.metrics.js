// Precision and recall maths.

// Computes precision, recall, and F1 from counts; a ratio is null when its denominator is 0.
export function computeMetrics({ tp = 0, fp = 0, tn = 0, fn = 0 }) {
  const ratio = (top, bottom) => (bottom === 0 ? null : top / bottom);
  const precision = ratio(tp, tp + fp);
  const recall = ratio(tp, tp + fn);
  const f1 =
    precision === null || recall === null || precision + recall === 0
      ? null
      : (2 * precision * recall) / (precision + recall);

  return { tp, fp, tn, fn, reviewed: tp + fp + tn + fn, precision, recall, f1 };
}
