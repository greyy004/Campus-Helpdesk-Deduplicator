// Database test of the submit pipeline (needs TEST_DATABASE_URL).

import { expect, test } from '@jest/globals';
import { randomUUID } from 'node:crypto';
import { createDatabasePool } from '../src/db/pool.js';
import { runMigrations } from '../src/db/migrate.js';
import { createCategory } from '../src/modules/category/category.model.js';
import { createDepartment } from '../src/modules/department/department.model.js';
import { createUser } from '../src/modules/user/user.model.js';
import { submitReport } from '../src/modules/reports/submit-report.service.js';
import { saveModelState } from '../src/modules/model-state/model-state.model.js';
import { extractFeatures } from '../src/algorithms/text/text.js';
import { trainNaiveBayes } from '../src/algorithms/classification/naive-bayes.js';
import { recordVerdict } from '../src/modules/tickets/tickets.service.js';
import { placementMetrics } from '../src/modules/evaluation/evaluation.model.js';

const databaseTest = process.env.TEST_DATABASE_URL ? test : test.skip;

databaseTest('submitReport groups duplicates, suggests a department and scores urgency', async () => {
  const pool = createDatabasePool(process.env.TEST_DATABASE_URL);

  try {
    await runMigrations(pool);
    const tag = randomUUID().slice(0, 8);
    const it = await createDepartment(pool, { name: `IT-${tag}` });
    const fac = await createDepartment(pool, { name: `Fac-${tag}` });
    const category = await createCategory(pool, { name: `Any-${tag}` });
    const student = await createUser(pool, {
      email: `s-${tag}@example.invalid`, passwordHash: 'x', displayName: 's', role: 'student',
    });
    const staff = await createUser(pool, {
      email: `t-${tag}@example.invalid`, passwordHash: 'x', displayName: 't', role: 'staff',
      departmentId: it.id,
    });

    const admin = await createUser(pool, {
      email: `a-${tag}@example.invalid`, passwordHash: 'x', displayName: 'a', role: 'admin',
    });
    // A paraphrase scores about 0.6, so use a stricter threshold than the 0.3 default.
    await saveModelState(pool, { key: 'settings', data: { threshold: 0.5 }, createdByUserId: admin.id });

    // Train a tiny classifier: labels are department ids.
    const ex = (title, label) => ({ features: extractFeatures(title, ''), label });
    await saveModelState(pool, {
      key: 'classifier',
      data: trainNaiveBayes([
        ex('wifi down network internet', it.id), ex('login portal password', it.id),
        ex('light broken chair classroom', fac.id), ex('water leak corridor', fac.id),
      ]),
    });
    const input = (title, description) => ({
      reporterUserId: student.id, categoryId: category.id, title, description,
    });
    const unique = `zq${tag.replace(/[^a-z]/g, 'x')}`;

    const first = await submitReport(pool, input(`wifi down ${unique}`, 'the internet network is down'));
    expect(first.match.ticketId).toBeNull();
    expect(first.report.similarity_score).toBeNull();
    expect(first.report.department_suggestion_id).toBe(it.id);

    const second = await submitReport(pool, input(`${unique} wifi not working`, 'network internet down again'));
    expect(second.match.ticketId).toBe(first.ticket.id);
    expect(Number(second.report.similarity_score)).toBeGreaterThanOrEqual(0.5);

    const other = await submitReport(pool, input('broken light', 'smoke and a flood in the classroom'));
    expect(other.match.ticketId).toBeNull();
    expect(other.urgency.source).toBe('keywords');
    expect(Number(other.report.urgency_score)).toBe(1);

    await recordVerdict(pool, { reportId: second.report.id, userId: staff.id, verdict: 'right' });
    await recordVerdict(pool, { reportId: other.report.id, userId: staff.id, verdict: 'right' });
    expect((await placementMetrics(pool)).tp).toBeGreaterThanOrEqual(1);
  } finally {
    await pool.end();
  }
});
