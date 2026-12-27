'use strict';

const crypto = require('node:crypto');
const { ProviderError } = require('../llm/errors');

const BATCH = 64;

/** Client for any OpenAI-compatible /embeddings endpoint. */
function createEmbedder(cfg) {
  if (!cfg?.provider) return null;
  const url = cfg.baseUrl.replace(/\/$/, '') + '/embeddings';
  return {
    model: cfg.model,
    async embed(texts, { signal } = {}) {
      const res = await fetch(url, {
        method: 'POST',
        signal: signal || AbortSignal.timeout(cfg.timeoutMs || 30_000),
        headers: { 'content-type': 'application/json', ...(cfg.apiKey ? { authorization: `Bearer ${cfg.apiKey}` } : {}) },
        body: JSON.stringify({ model: cfg.model, input: texts }),
      });
      if (!res.ok) throw await ProviderError.fromResponse('embeddings', res);
      const { data } = await res.json();
      if (!Array.isArray(data) || data.length !== texts.length) throw new Error('embeddings: unexpected response');
      return [...data].sort((a, b) => a.index - b.index).map((d) => normalize(Float32Array.from(d.embedding)));
    },
  };
}

/** Scale to length 1 so similarity is a plain dot product. */
function normalize(v) {
  let sum = 0;
  for (const x of v) sum += x * x;
  const length = Math.sqrt(sum) || 1;
  return v.map((x) => x / length);
}

function dot(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i] * b[i];
  return sum;
}

/** Embed every chunk, reusing stored vectors for text that has not changed. */
async function embedChunks(docs, embedder, store) {
  const text = (d) => [d.title, d.heading, d.text].filter(Boolean).join('\n');
  const keyOf = (d) => crypto.createHash('sha256').update(`${embedder.model}\0${text(d)}`).digest('hex');
  const vectors = new Map();
  const missing = [];
  for (const d of docs) {
    const key = keyOf(d);
    const cached = store?.getVector(key);
    if (cached) vectors.set(d.id, cached);
    else missing.push({ d, key });
  }
  for (let i = 0; i < missing.length; i += BATCH) {
    const batch = missing.slice(i, i + BATCH);
    const result = await embedder.embed(batch.map(({ d }) => text(d)));
    batch.forEach(({ d }, j) => vectors.set(d.id, result[j]));
    store?.putVectors(batch.map(({ key }, j) => [key, result[j]]));
  }
  return { vectors, embedded: missing.length };
}

module.exports = { createEmbedder, embedChunks, normalize, dot };
