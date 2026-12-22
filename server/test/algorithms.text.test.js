// Unit tests for text processing.

import { expect, test } from '@jest/globals';
import { charNgrams, extractFeatures, stem, tokenize, wordNgrams } from '../src/algorithms/text/text.js';

test('normalizes the documented example', () => {
  const tokens = tokenize('Lab 2 projector is disconnected!');
  expect(tokens).toEqual(['lab', '2', 'projector', 'disconnect']);
  expect(wordNgrams(tokens, 2)).toEqual(['lab 2', '2 projector', 'projector disconnect']);
  expect(charNgrams(['projector'], 3)).toEqual(['pro', 'roj', 'oje', 'jec', 'ect', 'cto', 'tor']);
});

test('keeps numbers and negation, drops stopwords and punctuation', () => {
  expect(tokenize('The WiFi is NOT working in Room 204!!')).toEqual(['wifi', 'not', 'work', 'room', '204']);
  expect(tokenize('')).toEqual([]);
  expect(tokenize(null)).toEqual([]);
});

test('strips accents and case', () => {
  expect(tokenize('Café')).toEqual(['cafe']);
});

test('suffix rules apply in order and keep short stems', () => {
  expect(stem('queries')).toBe('query');
  expect(stem('classes')).toBe('class');
  expect(stem('class')).toBe('class');
  expect(stem('bring')).toBe('bring');
  expect(stem('lights')).toBe('light');
  expect(stem('2')).toBe('2');
});

test('features separate words, bigrams and character trigrams', () => {
  const features = extractFeatures('Projector broken', 'in lab 2');
  expect(features).toContain('w:projector');
  expect(features).toContain('b:broken lab');
  expect(features).toContain('c:pro');
});

test('the same text gives the same features', () => {
  expect(extractFeatures('A b', 'c')).toEqual(extractFeatures('A b', 'c'));
});
