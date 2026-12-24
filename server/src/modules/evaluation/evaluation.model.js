// SQL for duplicate-detection metrics from the child_review view.

import { computeMetrics } from './evaluation.metrics.js';

// Overall counts, precision, and recall for graded reports.
export async function placementMetrics(db) {
  const result = await db.query(
    `SELECT
       count(*) FILTER (WHERE outcome = 'true_positive')::int AS tp,
       count(*) FILTER (WHERE outcome = 'false_positive')::int AS fp,
       count(*) FILTER (WHERE outcome = 'true_negative')::int AS tn,
       count(*) FILTER (WHERE outcome = 'false_negative')::int AS fn
     FROM public.child_review`,
  );

  return computeMetrics(result.rows[0]);
}

// Precision per similarity-score bucket, for threshold tuning.
export async function metricsBySimilarityBucket(db, bucketWidth = 0.1) {
  const result = await db.query(
    `SELECT floor(p.similarity_score / $1) * $1 AS bucket_start,
            count(*) FILTER (WHERE r.outcome = 'true_positive')::int AS tp,
            count(*) FILTER (WHERE r.outcome = 'false_positive')::int AS fp
     FROM public.child_review r
     JOIN public.placements p ON p.child_report_id = r.child_report_id
     WHERE r.algorithm_attached AND r.verdict IS NOT NULL
     GROUP BY 1 ORDER BY 1`,
    [bucketWidth],
  );

  return result.rows.map((row) => ({
    bucketStart: Number(row.bucket_start),
    ...computeMetrics({ tp: row.tp, fp: row.fp }),
  }));
}
