// TF-IDF vectors and cosine similarity over sparse objects.

// A model with no documents; plain JSON so it can be stored.
export function emptyModel() {
  return { docCount: 0, df: {} };
}

// Returns a new model that counts one more document.
export function addDocument(model, features) {
  const df = { ...model.df };

  for (const term of new Set(features)) {
    df[term] = (df[term] ?? 0) + 1;
  }

  return { docCount: model.docCount + 1, df };
}

// Builds a model from many documents.
export function buildModel(documents) {
  return documents.reduce(addDocument, emptyModel());
}

// IDF of a term: log((N+1)/(df+1)) + 1.
export function idf(model, term) {
  return Math.log((model.docCount + 1) / ((model.df[term] ?? 0) + 1)) + 1;
}

// Counts how often each term appears.
export function termCounts(features) {
  const counts = new Map();

  for (const term of features) {
    counts.set(term, (counts.get(term) ?? 0) + 1);
  }

  return counts;
}

// TF-IDF vector: (1 + log count) * IDF per term.
export function vectorize(features, model) {
  const vector = {};

  for (const [term, count] of termCounts(features)) {
    vector[term] = (1 + Math.log(count)) * idf(model, term);
  }

  return vector;
}

// Length of a vector.
export function magnitude(vector) {
  let sum = 0;

  for (const weight of Object.values(vector)) sum += weight * weight;

  return Math.sqrt(sum);
}

// Cosine of the angle between two vectors; 0 if either is empty.
export function cosineSimilarity(a, b) {
  const magA = magnitude(a);
  const magB = magnitude(b);

  if (magA === 0 || magB === 0) return 0;

  const [small, large] = Object.keys(a).length <= Object.keys(b).length ? [a, b] : [b, a];
  let dot = 0;

  for (const [term, weight] of Object.entries(small)) {
    if (Object.hasOwn(large, term)) dot += weight * large[term];
  }

  return dot / (magA * magB);
}
