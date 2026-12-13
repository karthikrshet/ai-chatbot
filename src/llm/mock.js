'use strict';

const { tokenize } = require('../knowledge/tokenizer');

/**
 * Offline "extractive" provider. It picks the sentences from the retrieved
 * sources that best match the question. Useful for local development, demos,
 * CI and as a zero-cost fallback - no API key, no network.
 */
function createMockProvider({ delayMs = 12, fallback } = {}) {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function answer(question, contexts) {
    if (!contexts || contexts.length === 0) return fallback;
    const q = new Set(tokenize(question));
    const candidates = [];
    contexts.slice(0, 3).forEach((ctx, ci) => {
      // Sentences under a matching heading ("## Pour over") get a bonus.
      const headingBonus = tokenize(`${ctx.heading || ''}`).filter((t) => q.has(t)).length;
      const sentences = ctx.text
        .replace(/^#+\s.*$/gm, '')
        .split(/(?<=[.!?])\s+|\n+/)
        .map((s) => s.replace(/^[-*]\s+/, '').trim())
        .filter((s) => s.length > 20);
      sentences.forEach((s, si) => {
        const overlap = tokenize(s).filter((t) => q.has(t)).length;
        if (overlap > 0 || headingBonus > 0) candidates.push({ s, score: overlap + headingBonus - ci, ci, si });
      });
    });
    if (candidates.length === 0) return fallback;
    // Keep only sentences that are nearly as relevant as the best one.
    const top = Math.max(...candidates.map((c) => c.score));
    const best = candidates
      .filter((c) => c.score >= top * 0.6)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
      .sort((a, b) => a.ci - b.ci || a.si - b.si)
      .map((c) => (/[.!?]$/.test(c.s) ? c.s : c.s + '.'));
    return best.join(' ');
  }

  return {
    name: 'mock',
    async *stream({ question, contexts, signal }) {
      const text = answer(question, contexts);
      for (const piece of text.match(/\S+\s*/g) || []) {
        if (signal?.aborted) return;
        if (delayMs) await sleep(delayMs);
        yield piece;
      }
    },
    answer,
  };
}

module.exports = { createMockProvider };
