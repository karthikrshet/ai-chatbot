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

function sanitizeOutput(text, { contexts = [], allowedUrls } = {}) {
  const allowed = allowedUrls || collectAllowedUrls(contexts);
  let out = String(text);

  // Markdown images -> removed entirely.
  out = out.replace(/!\[[^\]]*\]\([^)]*\)/g, '');
  // Raw HTML tags -> removed.
  out = out.replace(/<\/?[a-z][^>]*>/gi, '');
  // Markdown links -> keep only if the URL is allowed.
  out = out.replace(/\[([^\]]{1,200})\]\(((?:[^()\s]|\([^()\s]*\))+)(?:\s+"[^"]*")?\)/g, (m, label, url) =>
    isAllowed(url, allowed) ? `[${label}](${url})` : label
  );
  // Bare URLs not from sources -> removed.
  out = out.replace(/(?<!\]\()https?:\/\/[^\s)<>"'\]]+/g, (url) => (isAllowed(url, allowed) ? url : '[link removed]'));

  return out.trim();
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
