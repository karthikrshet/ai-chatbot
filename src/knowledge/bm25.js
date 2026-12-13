'use strict';

const { tokenize } = require('./tokenizer');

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
    this.avgdl = 0;
  }

  add(doc) {
    const tokens = tokenize(`${doc.title || ''} ${doc.heading || ''} ${doc.text}`);
    const tf = new Map();
    for (const t of tokens) tf.set(t, (tf.get(t) || 0) + 1);
    for (const t of tf.keys()) this.df.set(t, (this.df.get(t) || 0) + 1);
    this.docs.push({ ...doc, tf, length: tokens.length });
    this.avgdl = this.docs.reduce((a, d) => a + d.length, 0) / this.docs.length;
  }

  idf(term) {
    const n = this.df.get(term) || 0;
    return Math.log(1 + (this.docs.length - n + 0.5) / (n + 0.5));
  }

  search(query, { topK = 4, minScore = 0 } = {}) {
    const terms = [...new Set(tokenize(query))];
    if (terms.length === 0 || this.docs.length === 0) return [];
    const scored = [];
    for (const doc of this.docs) {
      let score = 0;
      for (const term of terms) {
        const f = doc.tf.get(term);
        if (!f) continue;
        const norm = 1 - this.b + this.b * (doc.length / (this.avgdl || 1));
        score += this.idf(term) * ((f * (this.k1 + 1)) / (f + this.k1 * norm));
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

module.exports = { BM25Index };
