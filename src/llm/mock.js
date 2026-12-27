'use strict';

const { tokenize } = require('../knowledge/tokenizer');
const { withinOneEdit, SYNONYMS } = require('../knowledge/bm25');

// Words that say little about the topic. Sharing only these with a page does
// not make the page an answer ("Do you offer gift wrapping?" / "We offer...").
const GENERIC = new Set(
  tokenize(
    'much many long often offer offers provide sell have get give take want need like tell know please help find show use work works make new good best available possible open company policy fast quick number any'
  )
);
const MIN_COVERAGE = 0.51;

// What kind of fact the question is after, and what such a fact looks like.
const INTENTS = [
  { ask: /\b(how much|price|cost|fee|charge)|कितने (का|की|रुपये)|cuánto cuesta|combien|wie viel/i, fact: /[$€£₹¥]\s?\d|\d\s?(?:usd|eur|inr|rs|€|₹)|\bfree\b/i },
  { ask: /\b(how (long|fast|soon|quick)|when|what time|hours)\b|कब|cuándo|quand|wann/i, fact: /\d.*\b(days?|hours?|minutes?|weeks?|months?)\b|\d{1,2}(:\d{2}|\s?[ap]m\b)|\b(19|20)\d{2}\b/i },
];

/**
 * Offline "extractive" provider. It picks the sentences from the retrieved
 * sources that best match the question. Useful for local development, demos,
 * CI and as a zero-cost fallback - no API key, no network.
 */
function createMockProvider({ delayMs = 12, fallback } = {}) {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const matches = (term, word) => term === word || (term.length >= 5 && withinOneEdit(term, word)) || (SYNONYMS.get(term) || []).includes(word);

  function answer(question, contexts) {
    if (!contexts || contexts.length === 0) return fallback;
    const terms = [...new Set(tokenize(question))];
    const topic = terms.filter((t) => !GENERIC.has(t));
    if (topic.length === 0) return fallback;
    const intent = INTENTS.find((i) => i.ask.test(question));
    const covered = (words, list) => list.filter((t) => words.some((w) => matches(t, w))).length;

    const candidates = [];
    contexts.slice(0, 3).forEach((ctx, ci) => {
      const heading = tokenize(ctx.heading || '');
      const about = [...heading, ...tokenize(ctx.title || '')];
      ctx.text
        .replace(/^#+\s.*$/gm, '')
        .split(/(?<=[.!?।。！？])\s*(?=\S)(?<=[।。！？]\s*|\s)|\n+/u)
        .map((s) => s.replace(/^[-*]\s+/, '').trim())
        .filter((s) => s.length > 8)
        .forEach((s, si) => {
          const words = tokenize(s);
          if (covered([...words, ...about], topic) / topic.length < MIN_COVERAGE) return;
          // Sentences under a matching heading ("## Pour over") get a bonus.
          const score = covered(words, terms) + covered(heading, terms) + (intent?.fact.test(s) ? 1.5 : 0) - ci * 0.75;
          if (score > 0) candidates.push({ s, score, ci, si });
        });
    });
    if (candidates.length === 0) return fallback;
    // "How do I..." wants the steps in order, not the best single sentence.
    const best = candidates.reduce((a, b) => (b.score > a.score ? b : a));
    if (/\bhow (do|to|can|should)\b/i.test(question) && covered(tokenize(contexts[best.ci].heading || ''), topic)) {
      const steps = candidates.filter((c) => c.ci === best.ci).slice(0, 4);
      return steps.map((c) => (/[.!?।]$/u.test(c.s) ? c.s : c.s + '.')).join(' ');
    }
    // Keep only sentences that are nearly as relevant as the best one.
    const top = Math.max(...candidates.map((c) => c.score));
    return candidates
      .filter((c) => c.score >= top * 0.6)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
      .sort((a, b) => a.ci - b.ci || a.si - b.si)
      .map((c) => (/[.!?।。！？]$/u.test(c.s) ? c.s : c.s + '.'))
      .join(' ');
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
