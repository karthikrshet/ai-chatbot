'use strict';

const ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  copy: '©',
  reg: '®',
  hellip: '…',
  mdash: '—',
  ndash: '–',
  rsquo: '’',
  lsquo: '‘',
  rdquo: '”',
  ldquo: '“',
};

function decodeEntities(text) {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, code) => {
    if (code[0] === '#') {
      const n = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : '';
    }
    return ENTITIES[code.toLowerCase()] ?? m;
  });
}

const TAG = /<(\/?)([a-z][a-z0-9-]*)((?:"[^"]*"|'[^']*'|[^'">])*)>/gi;
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);

function isHidden(attrs) {
  if (/\saria-hidden\s*=\s*["']?true/i.test(attrs)) return true;
  if (/\sstyle\s*=\s*(["'])(?:(?!\1).)*?(?:display\s*:\s*none|visibility\s*:\s*hidden)/i.test(attrs)) return true;
  // Look for the bare attribute only: class="overflow-hidden" is visible.
  return /\shidden(?=[\s=/]|$)/i.test(attrs.replace(/"[^"]*"|'[^']*'/g, '""'));
}

/** Remove hidden elements together with everything nested inside them. */
function dropHiddenElements(html) {
  let out = '';
  let last = 0;
  let skipping = null;
  let depth = 0;
  for (const m of html.matchAll(TAG)) {
    const name = m[2].toLowerCase();
    if (skipping) {
      if (name !== skipping) continue;
      depth += m[1] ? -1 : 1;
      if (depth === 0) {
        skipping = null;
        last = m.index + m[0].length;
      }
    } else if (!m[1] && !VOID.has(name) && isHidden(m[3])) {
      out += html.slice(last, m.index) + ' ';
      skipping = name;
      depth = 1;
    }
  }
  return skipping ? out : out + html.slice(last);
}

/**
 * Convert HTML into readable plain text for indexing.
 *
 * Security: scripts, styles, comments, templates and elements hidden with
 * `hidden`, `aria-hidden="true"` or inline `display:none` are dropped.
 * Hidden text is a classic place to plant indirect prompt injections that
 * a human visitor would never see.
 */
function htmlToText(html) {
  let s = String(html || '');
  const title = (s.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1];

  s = s.replace(/<!--[\s\S]*?-->/g, ' ');
  s = s.replace(/<(script|style|noscript|template|svg|iframe|object|head)\b[\s\S]*?<\/\1\s*>/gi, ' ');
  s = dropHiddenElements(s);
  s = s.replace(/<(br|\/p|\/div|\/li|\/tr|\/h[1-6]|\/section|\/article|\/header|\/footer)\b[^>]*>/gi, '\n');
  s = s.replace(/<h([1-6])\b[^>]*>/gi, (_, n) => '\n' + '#'.repeat(Number(n)) + ' ');
  s = s.replace(/<li\b[^>]*>/gi, '\n- ');
  s = s.replace(/<[^>]+>/g, ' ');
  s = decodeEntities(s);
  s = s
    .split('\n')
    .map((l) => l.replace(/[ \t\f\v]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return { title: title ? decodeEntities(title).trim() : null, text: s };
}

module.exports = { htmlToText, decodeEntities };
