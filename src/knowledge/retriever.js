'use strict';

const { dot } = require('./embeddings');

const RRF_K = 60;
const CANDIDATES = 20;

/**
 * Searches by keywords, and by meaning when embeddings are configured. The two
 * rankings are merged with reciprocal rank fusion, which needs no tuning
 * between their very different score scales.
 */
class Retriever {
  constructor({ index, vectors = null, embedder = null, minSimilarity = 0.35, logger }) {
    Object.assign(this, { index, vectors, embedder, minSimilarity, logger });
  }

  get size() {
    return this.index.size;
  }

  get semantic() {
    return Boolean(this.vectors && this.embedder);
  }

  async search(query, { topK = 4, minScore = 0, signal } = {}) {
    const keyword = this.index.search(query, { topK: this.semantic ? CANDIDATES : topK, minScore });
    if (!this.semantic) return keyword;

    let queryVector;
    try {
      [queryVector] = await this.embedder.embed([query], { signal });
    } catch (err) {
      if (signal?.aborted) throw err;
      this.logger?.warn('semantic search unavailable, using keywords only', { error: err.message });
      return keyword.slice(0, topK);
    }

    const semantic = this.index.docs
      .map((doc) => ({ doc, similarity: this.vectors.has(doc.id) ? dot(queryVector, this.vectors.get(doc.id)) : -1 }))
      .filter((r) => r.similarity >= this.minSimilarity)
      .sort((a, b) => b.similarity - a.similarity)
      .slice(0, CANDIDATES);

    const merged = new Map();
    const add = (doc, rank) => {
      const entry = merged.get(doc.id) || { doc, score: 0 };
      entry.score += 1 / (RRF_K + rank + 1);
      merged.set(doc.id, entry);
    };
    keyword.forEach(add);
    semantic.forEach(({ doc }, rank) => add(doc, rank));
    return [...merged.values()]
      .sort((a, b) => b.score - a.score)
      .slice(0, topK)
      .map(({ doc, score }) => ({
        id: doc.id,
        title: doc.title,
        heading: doc.heading,
        source: doc.source,
        url: doc.url,
        text: doc.text,
        score: Number(score.toFixed(4)),
      }));
  }
}

module.exports = { Retriever };
