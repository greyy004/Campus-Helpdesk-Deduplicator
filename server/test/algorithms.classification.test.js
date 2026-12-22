// Unit tests for the Naive Bayes classifier.

import { expect, test } from '@jest/globals';
import { extractFeatures } from '../src/algorithms/text/text.js';
import { predictDepartment, trainNaiveBayes } from '../src/algorithms/classification/naive-bayes.js';

const ex = (title, label) => ({ features: extractFeatures(title, ''), label });
const model = trainNaiveBayes([
  ex('wifi down in library', 'IT'),
  ex('cannot login to the portal', 'IT'),
  ex('network cable broken', 'IT'),
  ex('classroom light not working', 'Facilities'),
  ex('water leak in corridor', 'Facilities'),
  ex('broken chair in lab', 'Facilities'),
]);

test('predicts the department of an unseen report', () => {
  expect(predictDepartment(model, extractFeatures('wifi not connecting', ''))[0].label).toBe('IT');
  expect(predictDepartment(model, extractFeatures('light broken in classroom', ''))[0].label).toBe('Facilities');
});

test('probabilities sum to 1', () => {
  const result = predictDepartment(model, extractFeatures('wifi', ''));
  expect(result.reduce((s, r) => s + r.probability, 0)).toBeCloseTo(1);
});

test('unseen words fall back to the prior; Laplace smoothing avoids zeros', () => {
  const result = predictDepartment(model, ['w:zzzz']);
  expect(result[0].probability).toBeCloseTo(0.5);
  expect(Number.isFinite(result[0].score)).toBe(true);
});

test('an empty model predicts nothing', () => {
  expect(predictDepartment({ alpha: 1, vocabularySize: 0, classes: {} }, ['w:a'])).toEqual([]);
});
