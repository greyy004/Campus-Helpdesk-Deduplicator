// Text processing: tokens, stems, and n-gram features.

// Common words dropped before matching; negation words are kept.
export const DEFAULT_STOPWORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'been', 'by', 'for', 'from', 'has', 'have',
  'in', 'is', 'it', 'its', 'of', 'on', 'or', 'that', 'the', 'to', 'was', 'were', 'will',
  'with', 'this', 'there', 'our', 'we', 'i', 'my', 'me',
]);
// Negation is never a stopword: "not working" must differ from "working".

// Suffix rules tried in order; the first match that leaves 3+ letters wins.
const SUFFIX_RULES = [
  ['sses', 'ss'],
  ['ies', 'y'],
  ['ing', ''],
  ['ed', ''],
  ['es', ''],
  ['s', ''],
];

// Strips one suffix from a word.
export function stem(token) {
  if (!/^[a-z]+$/.test(token) || token.endsWith('ss')) return token;

  for (const [suffix, replacement] of SUFFIX_RULES) {
    if (token.endsWith(suffix) && token.length - suffix.length >= 3) {
      return token.slice(0, token.length - suffix.length) + replacement;
    }
  }

  return token;
}

// Lowercases, removes punctuation and stopwords, and stems.
export function tokenize(text, { stopwords = DEFAULT_STOPWORDS } = {}) {
  const cleaned = String(text ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

  if (cleaned === '') return [];

  return cleaned
    .split(' ')
    .filter((token) => !stopwords.has(token))
    .map(stem);
}

// Joins n neighbouring tokens into phrases.
export function wordNgrams(tokens, n = 2) {
  const grams = [];

  for (let i = 0; i + n <= tokens.length; i += 1) {
    grams.push(tokens.slice(i, i + n).join(' '));
  }

  return grams;
}

// Character n-grams of each long enough token.
export function charNgrams(tokens, n = 3) {
  const grams = [];

  for (const token of tokens) {
    if (token.length <= n) continue;
    for (let i = 0; i + n <= token.length; i += 1) {
      grams.push(token.slice(i, i + n));
    }
  }

  return grams;
}

// Word, bigram, and character-trigram features of a report.
export function extractFeatures(title, description, options = {}) {
  const tokens = tokenize(`${title ?? ''} ${description ?? ''}`, options);

  return [
    ...tokens.map((t) => `w:${t}`),
    ...wordNgrams(tokens, 2).map((g) => `b:${g}`),
    ...charNgrams(tokens, 3).map((g) => `c:${g}`),
  ];
}
