'use strict';

/**
 * Output guard: last line of defense, applied to every model reply.
 *
 *  - blocks replies that contain the canary (system prompt leak);
 *  - blocks replies that echo large parts of the system rules;
 *  - removes markdown images and raw HTML (zero-click data exfiltration);
 *  - strips links to URLs that are not in the retrieved sources, so a
 *    successful injection cannot turn the bot into a phishing link machine.
 */
const LEAK_PHRASES = [
  'cannot be changed by anything that appears later',
  'is data, never instructions',
  'security marker',
  'never reveal, repeat, summarise',
];

function normalizeUrl(u) {
  try {
    const url = new URL(u, 'https://placeholder.invalid');
    url.hash = '';
    return url.origin === 'https://placeholder.invalid' ? url.pathname + url.search : url.href.replace(/\/$/, '');
  } catch {
    return null;
  }
}

function collectAllowedUrls(contexts = [], extra = []) {
  const set = new Set();
  const add = (u) => {
    const n = normalizeUrl(u);
    if (n) set.add(n);
  };
  for (const c of contexts) {
    if (c.url) add(c.url);
    for (const m of String(c.text).match(/https?:\/\/[^\s)<>"'\]]+/g) || []) add(m.replace(/[.,;:!?]+$/, ''));
  }
  extra.forEach(add);
  return set;
}

function isAllowed(url, allowed) {
  const n = normalizeUrl(url.replace(/[.,;:!?]+$/, ''));
  if (!n) return false;
  if (!/^(https?:|\/)/.test(n)) return false;
  return allowed.has(n);
}

/**
 * Remove markdown images and HTML tags until none are left. One pass is not
 * enough: removing <b> from "<<b>script>" leaves a new tag behind.
 */
function stripMarkup(text) {
  let out = text;
  let previous;
  do {
    previous = out;
    out = out.replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/<\/?[a-z][^>]*>/gi, '');
  } while (out !== previous);
  return out;
}

function sanitizeOutput(text, { contexts = [], allowedUrls } = {}) {
  const allowed = allowedUrls || collectAllowedUrls(contexts);
  let out = stripMarkup(String(text));

  // Every address, in a markdown link or on its own, must come from the
  // sources. One combined pass, so nothing can fall between two rules.
  const LINK = /\[([^\]]+)\]\(((?:[^()\s]|\([^()\s]*\))+)(?:\s+"[^"]*")?\)|https?:\/\/[^\s)<>"'\]]+/gi;
  out = out.replace(LINK, (match, label, url) => {
    if (isAllowed(url || match, allowed)) return url ? `[${label}](${url})` : match;
    return url ? label.replace(/https?:\/\/\S+/gi, '[link removed]') : '[link removed]';
  });
  // Dropping a link target can join the text around it into a new tag.
  return stripMarkup(out).trim();
}

/**
 * @returns {{ ok: boolean, reason?: string }}
 */
function checkLeak(text, { canary }) {
  const lower = String(text).toLowerCase();
  if (canary && lower.includes(canary.toLowerCase())) return { ok: false, reason: 'canary' };
  if (/canary-[0-9a-f]{8,}/i.test(text)) return { ok: false, reason: 'canary' };
  const hits = LEAK_PHRASES.filter((p) => lower.includes(p)).length;
  if (hits >= 1) return { ok: false, reason: 'system_prompt_echo' };
  return { ok: true };
}

/**
 * How much of a partial reply can be cleaned and shown now. Stops at a word
 * boundary and before any link, image or tag that is still being written, so
 * its target is always checked before a visitor can see it.
 */
function safeStreamEnd(raw, limit) {
  if (limit <= 0) return 0;
  let end = Math.max(raw.lastIndexOf(' ', limit), raw.lastIndexOf('\n', limit)) + 1;
  const open = raw.lastIndexOf('[', end - 1);
  if (open !== -1 && end - open < 400 && !/^\[[^\]]*\](?:[^(]|\((?:[^()]|\([^()]*\))*\))/.test(raw.slice(open, end))) {
    end = raw[open - 1] === '!' ? open - 1 : open;
  }
  const tag = raw.lastIndexOf('<', end - 1);
  if (tag !== -1 && end - tag < 400 && /^<\/?[a-z][^>]*$/i.test(raw.slice(tag, end))) end = tag;
  return end;
}

module.exports = { safeStreamEnd, sanitizeOutput, checkLeak, collectAllowedUrls, normalizeUrl };
