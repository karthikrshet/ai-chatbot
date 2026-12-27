'use strict';

const STOPWORDS = new Set(
  `a an and are as at be but by can could did do does for from had has have how i if in into is it its
  me my of on or our so than that the their them then there these they this to too was we were what when
  where which who why will with would you your yours about also any just more most not no only other some
  such very should may might must shall am been being here hers him his her he she us ours`.split(/\s+/)
);

/**
 * Light suffix stripper (a much smaller cousin of the Porter stemmer).
 * Good enough for keyword retrieval and fully deterministic.
 */
function stem(word) {
  if (word.length <= 3) return word;
  const rules = [
    ['ies', 'y'],
    ['sses', 'ss'],
    ['ing', ''],
    ['edly', ''],
    ['ed', ''],
    ['ly', ''],
    ['es', ''],
    ['s', ''],
  ];
  for (const [suffix, repl] of rules) {
    if (word.endsWith(suffix) && word.length - suffix.length >= 3) {
      if (suffix === 's' && word.endsWith('ss')) return word;
      const base = word.slice(0, -suffix.length) + repl;
      // shipping -> ship, but keep roll(ing), press(ed), buzz(ing).
      if ((suffix === 'ing' || suffix === 'ed') && /([bdfgkmnprt])\1$/.test(base)) return base.slice(0, -1);
      return base;
    }
  }
  return word;
}

// Scripts written without spaces between words are indexed as character pairs.
const UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}]/u;

function bigrams(word) {
  const chars = [...word];
  if (chars.length < 3) return [word];
  return chars.slice(0, -1).map((c, i) => c + chars[i + 1]);
}

/**
 * Unicode-aware tokenizer: lowercases, splits on non letters/numbers,
 * removes stopwords and applies stemming.
 */
function tokenize(text) {
  if (!text) return [];
  const words = String(text)
    .toLowerCase()
    .normalize('NFKC')
    // Zero-width (non-)joiners only affect rendering in Indic/Persian text.
    .replace(/[\u200C\u200D]/g, '')
    // \p{M} keeps vowel signs attached: without it "शिपिंग" falls apart.
    .split(/[^\p{L}\p{N}\p{M}]+/u)
    .filter(Boolean);
  const out = [];
  for (const w of words) {
    if (UNSPACED.test(w)) {
      out.push(...bigrams(w));
      continue;
    }
    if (STOPWORDS.has(w)) continue;
    if (w.length === 1 && !/\p{N}/u.test(w)) continue;
    out.push(stem(w));
  }
  return out;
}

module.exports = { tokenize, stem, STOPWORDS };
