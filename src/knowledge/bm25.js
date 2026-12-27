'use strict';

const { tokenize } = require('./tokenizer');

/**
 * Everyday words for the same thing on business websites. Kept short on
 * purpose: embeddings (EMBEDDINGS_PROVIDER) cover meaning in general.
 */
const SYNONYMS = new Map();
for (const group of ['price pricing cost fee charge', 'delivery shipping postage dispatch', 'refund return', 'cancel terminate', 'buy purchase', 'phone telephone call', 'hours opening', 'cafe shop store location address']) {
  const terms = [...new Set(tokenize(group))];
  for (const t of terms) SYNONYMS.set(t, terms.filter((other) => other !== t));
}
const SYNONYM_WEIGHT = 0.4;
const HOW_MUCH_WEIGHT = 0.8; // the visitor did ask for a price, just in other words
const HEADING_BOOST = 2;

/** True when a and b differ by one insert, delete, replace or swap. */
function withinOneEdit(a, b) {
  if (a.length > b.length) [a, b] = [b, a];
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length === b.length) {
    if (a.slice(i + 1) === b.slice(i + 1)) return true;
    return a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2);
  }
  return a.slice(i) === b.slice(i + 1);
}

/**
 * In-memory Okapi BM25 index. Fast (sub-millisecond for thousands of chunks),
 * dependency-free, and needs no embedding API, so your content never leaves
 * your server just to be indexed.
 */
class BM25Index {
  constructor({ k1 = 1.4, b = 0.75 } = {}) {
    this.k1 = k1;
    this.b = b;
    this.docs = [];
    this.df = new Map();
    this.totalLength = 0;
    this.fuzzyCache = new Map();
  }

  add(doc) {
    const tokens = tokenize(`${doc.title || ''} ${doc.heading || ''} ${doc.text}`);
    const tf = new Map();
    for (const t of tokens) tf.set(t, (tf.get(t) || 0) + 1);
    // A section's heading says what it is about, so its words count extra.
    for (const t of tokenize(doc.heading || '')) tf.set(t, tf.get(t) + HEADING_BOOST);
    for (const t of tf.keys()) this.df.set(t, (this.df.get(t) || 0) + 1);
    this.docs.push({ ...doc, tf, length: tokens.length });
    this.totalLength += tokens.length;
    this.fuzzyCache.clear();
  }

  get avgdl() {
    return this.docs.length ? this.totalLength / this.docs.length : 0;
  }

  /**
   * Resolve a query term to an indexed term. Unknown words of 5+ letters are
   * matched to the closest known word one edit away ("shiping" -> "shipping").
   */
  resolve(term) {
    if (this.df.has(term)) return { term, weight: 1 };
    if (term.length < 5 || /\p{N}/u.test(term)) return null;
    if (this.fuzzyCache.has(term)) return this.fuzzyCache.get(term);
    let best = null;
    for (const candidate of this.df.keys()) {
      if (Math.abs(candidate.length - term.length) > 1 || candidate.length < 4) continue;
      if (!withinOneEdit(term, candidate)) continue;
      if (!best || this.df.get(candidate) > this.df.get(best)) best = candidate;
    }
    const result = best ? { term: best, weight: 0.7 } : null;
    if (this.fuzzyCache.size > 5000) this.fuzzyCache.clear();
    this.fuzzyCache.set(term, result);
    return result;
  }

  idf(term) {
    const n = this.df.get(term) || 0;
    return Math.log(1 + (this.docs.length - n + 0.5) / (n + 0.5));
  }

  search(query, { topK = 4, minScore = 0 } = {}) {
    if (this.docs.length === 0) return [];
    const weights = new Map();
    const want = (term, weight) => weights.set(term, Math.max(weight, weights.get(term) || 0));
    for (const word of tokenize(query)) {
      const found = this.resolve(word);
      if (found) want(found.term, found.weight);
      for (const other of SYNONYMS.get(found?.term || word) || []) if (this.df.has(other)) want(other, SYNONYM_WEIGHT);
    }
    if (/\bhow much\b/i.test(query)) {
      for (const t of tokenize('cost price')) if (this.df.has(t)) want(t, HOW_MUCH_WEIGHT);
    }
    const terms = [...weights].map(([term, weight]) => ({ term, weight }));
    if (terms.length === 0) return [];
    const avgdl = this.avgdl || 1;
    const scored = [];
    for (const doc of this.docs) {
      let score = 0;
      for (const { term, weight } of terms) {
        const f = doc.tf.get(term);
        if (!f) continue;
        const norm = 1 - this.b + this.b * (doc.length / avgdl);
        score += weight * this.idf(term) * ((f * (this.k1 + 1)) / (f + this.k1 * norm));
      }
      if (score > minScore) scored.push({ doc, score });
    }
    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, topK).map(({ doc, score }) => ({
      id: doc.id,
      title: doc.title,
      heading: doc.heading,
      source: doc.source,
      url: doc.url,
      text: doc.text,
      score: Number(score.toFixed(4)),
    }));
  }

  get size() {
    return this.docs.length;
  }
}

module.exports = { BM25Index, withinOneEdit, SYNONYMS };
