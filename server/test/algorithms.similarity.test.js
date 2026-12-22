// Unit tests for TF-IDF and cosine similarity.

import { expect, test } from '@jest/globals';
import { extractFeatures } from '../src/algorithms/text/text.js';
import {
  addDocument, buildModel, cosineSimilarity, emptyModel, idf, vectorize,
} from '../src/algorithms/similarity/tfidf.js';

const docs = [
  extractFeatures('Wifi down in library', 'the wifi is not working'),
  extractFeatures('Library wifi not working', 'cannot connect to wifi'),
  extractFeatures('Projector broken', 'lab 2 projector does not turn on'),
];
const model = buildModel(docs);

test('IDF follows log((N+1)/(df+1))+1', () => {
  expect(model.docCount).toBe(3);
  expect(idf(model, 'w:wifi')).toBeCloseTo(Math.log(4 / 3) + 1);
  expect(idf(model, 'w:projector')).toBeCloseTo(Math.log(4 / 2) + 1);
  expect(idf(model, 'w:never-seen')).toBeCloseTo(Math.log(4) + 1);
});

test('term frequency is 1 + log(count)', () => {
  const v = vectorize(['w:a', 'w:a', 'w:a'], emptyModel());
  expect(v['w:a']).toBeCloseTo((1 + Math.log(3)) * (Math.log(1) + 1));
});

test('cosine: identical is 1, disjoint is 0, empty is 0', () => {
  const a = vectorize(docs[0], model);
  expect(cosineSimilarity(a, a)).toBeCloseTo(1);
  expect(cosineSimilarity({ x: 1 }, { y: 1 })).toBe(0);
  expect(cosineSimilarity({}, a)).toBe(0);
});

test('paraphrased wifi reports score higher than a projector report', () => {
  const [a, b, c] = docs.map((d) => vectorize(d, model));
  expect(cosineSimilarity(a, b)).toBeGreaterThan(cosineSimilarity(a, c));
  expect(cosineSimilarity(a, b)).toBeGreaterThan(0.3);
});

test('addDocument does not change the old model', () => {
  const before = JSON.stringify(model);
  const next = addDocument(model, ['w:new']);
  expect(JSON.stringify(model)).toBe(before);
  expect(next.docCount).toBe(4);
  expect(next.df['w:new']).toBe(1);
});
