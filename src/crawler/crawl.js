'use strict';

const fs = require('node:fs');
const http = require('node:http');
const https = require('node:https');
const path = require('node:path');
const crypto = require('node:crypto');
const { htmlToText, decodeEntities } = require('../knowledge/html');
const { parseRobots } = require('./robots');
const { assertPublicUrl, guardedLookup } = require('./ssrf');

const USER_AGENT = 'AIChatbot-Crawler/1.0 (+https://github.com/karthikrshet/ai-chatbot)';
const MAX_BYTES = 2 * 1024 * 1024;
const MAX_SITEMAPS = 20;
const SKIP_EXT = /\.(png|jpe?g|gif|webp|svg|ico|pdf|zip|gz|mp4|mp3|webm|woff2?|ttf|css|js|json|xml|rss|atom)$/i;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** One GET without redirects. The connection itself uses the SSRF-safe lookup. */
function request(url, { allowPrivate, timeoutMs, accept }) {
  return new Promise((resolve, reject) => {
    const client = url.startsWith('https:') ? https : http;
    const req = client.get(
      url,
      {
        signal: AbortSignal.timeout(timeoutMs),
        lookup: allowPrivate ? undefined : guardedLookup,
        headers: { 'user-agent': USER_AGENT, accept, 'accept-encoding': 'identity' },
      },
      (res) => {
        const chunks = [];
        let size = 0;
        res.on('data', (chunk) => {
          size += chunk.length;
          if (size > MAX_BYTES) return res.destroy(new Error(`Too large: ${url}`));
          chunks.push(chunk);
        });
        res.on('error', reject);
        res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, text: Buffer.concat(chunks).toString('utf8') }));
      }
    );
    req.on('error', reject);
  });
}

/** Fetch with timeout, size cap and SSRF check on every hop (manual redirects). */
async function safeFetch(url, { allowPrivate = false, timeoutMs = 10_000, maxRedirects = 5, accept = 'text/html' } = {}) {
  let current = url;
  for (let hop = 0; hop <= maxRedirects; hop++) {
    await assertPublicUrl(current, { allowPrivate });
    const res = await request(current, { allowPrivate, timeoutMs, accept });
    if (res.status >= 300 && res.status < 400 && res.headers.location) {
      current = new URL(res.headers.location, current).href;
      continue;
    }
    return { url: current, status: res.status, contentType: res.headers['content-type'] || '', text: res.text };
  }
  throw new Error(`Too many redirects: ${url}`);
}

function normalize(href, base) {
  try {
    const u = new URL(href, base);
    if (!['http:', 'https:'].includes(u.protocol)) return null;
    u.hash = '';
    // Drop common tracking parameters so we don't crawl duplicates.
    for (const p of [...u.searchParams.keys()]) {
      if (/^(utm_|fbclid|gclid|ref$|mc_)/i.test(p)) u.searchParams.delete(p);
    }
    return u.href;
  } catch {
    return null;
  }
}

function extractLinks(html, base) {
  const links = new Set();
  const re = /<a\b[^>]*\bhref\s*=\s*["']([^"'#][^"']*)["'][^>]*>/gi;
  let m;
  while ((m = re.exec(html))) {
    if (/\brel\s*=\s*["'][^"']*nofollow/i.test(m[0])) continue;
    const n = normalize(m[1], base);
    if (n) links.add(n);
  }
  return [...links];
}

function extractSitemapUrls(xml) {
  return [...String(xml).matchAll(/<loc>\s*(?:<!\[CDATA\[)?\s*([^<\s\]]+)\s*(?:\]\]>)?\s*<\/loc>/gi)].map((m) => decodeEntities(m[1].trim()));
}

/** Prefer <main>/<article> content and drop nav/header/footer boilerplate. */
function mainContent(html) {
  const main = html.match(/<main\b[\s\S]*?<\/main>/i) || html.match(/<article\b[\s\S]*?<\/article>/i);
  const body = main ? main[0] : html;
  return body.replace(/<(nav|header|footer|aside|form)\b[\s\S]*?<\/\1\s*>/gi, ' ');
}

function slugFor(url) {
  const u = new URL(url);
  const base = (u.pathname.replace(/\/+$/, '') || '/index').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'index';
  const hash = crypto.createHash('sha1').update(url).digest('hex').slice(0, 6);
  return `${base.slice(0, 60)}-${hash}.md`;
}

/**
 * Crawl a website (same origin only) and save each page as Markdown with
 * front matter, ready for the knowledge base.
 *
 * @param {string} startUrl
 * @param {object} opts
 * @param {string} opts.outDir         where to write .md files (cleaned first)
 * @param {number} [opts.maxPages=50]
 * @param {number} [opts.delayMs=500]  politeness delay between requests
 * @param {boolean} [opts.allowPrivate=false]
 * @param {string[]} [opts.include]    only crawl paths starting with these prefixes
 * @param {string[]} [opts.exclude]    skip paths starting with these prefixes
 * @param {(msg:string)=>void} [opts.onLog]
 */
async function crawlSite(startUrl, opts = {}) {
  const {
    outDir,
    maxPages = 50,
    delayMs = 500,
    allowPrivate = false,
    include = [],
    exclude = [],
    onLog = () => {},
  } = opts;
  if (!outDir) throw new Error('outDir is required');

  const start = new URL(normalize(startUrl) || startUrl);
  await assertPublicUrl(start.href, { allowPrivate });
  const origin = start.origin;

  // robots.txt + sitemap discovery
  let robots = parseRobots('');
  try {
    const r = await safeFetch(`${origin}/robots.txt`, { allowPrivate, accept: 'text/plain' });
    if (r.status === 200) robots = parseRobots(r.text);
  } catch {
    /* no robots.txt */
  }

  const queue = [start.href];
  const seen = new Set(queue);
  // Sitemap indexes (the WordPress and Shopify default) point to more sitemaps.
  const sitemaps = robots.sitemaps.length ? robots.sitemaps.slice(0, 5) : [`${origin}/sitemap.xml`];
  const seenSitemaps = new Set(sitemaps);
  for (let i = 0; i < sitemaps.length && i < MAX_SITEMAPS; i++) {
    try {
      const r = await safeFetch(sitemaps[i], { allowPrivate, accept: 'application/xml,text/xml' });
      if (r.status !== 200) continue;
      const isIndex = /<sitemapindex\b/i.test(r.text);
      for (const loc of extractSitemapUrls(r.text)) {
        const n = normalize(loc, origin);
        if (!n || new URL(n).origin !== origin) continue;
        if (isIndex) {
          if (!seenSitemaps.has(n)) sitemaps.push(n);
          seenSitemaps.add(n);
        } else if (!seen.has(n)) {
          seen.add(n);
          queue.push(n);
        }
      }
    } catch {
      /* no sitemap */
    }
  }

  const tmpDir = `${outDir}.tmp-${process.pid}`;
  fs.rmSync(tmpDir, { recursive: true, force: true });
  fs.mkdirSync(tmpDir, { recursive: true });

  const pages = [];
  const errors = [];
  const done = new Set(); // final URLs after redirects

  const allowedPath = (u) => {
    const { pathname } = new URL(u);
    if (include.length && !include.some((p) => pathname.startsWith(p))) return false;
    if (exclude.some((p) => pathname.startsWith(p))) return false;
    return robots.isAllowed(pathname);
  };

  while (queue.length && pages.length < maxPages) {
    const url = queue.shift();
    if (new URL(url).origin !== origin || SKIP_EXT.test(new URL(url).pathname) || !allowedPath(url)) continue;

    try {
      const res = await safeFetch(url, { allowPrivate });
      if (new URL(res.url).origin !== origin) continue; // redirected off-site
      if (done.has(res.url)) continue; // redirect to a page we already have
      done.add(res.url);
      if (res.status !== 200 || !/text\/html|application\/xhtml/i.test(res.contentType)) continue;
      if (/<meta[^>]+name=["']robots["'][^>]+content=["'][^"']*noindex/i.test(res.text)) continue;

      const { title } = htmlToText(res.text);
      const { text } = htmlToText(mainContent(res.text));
      if (text.length > 80) {
        const safeTitle = (title || new URL(url).pathname).replace(/[\r\n"]/g, ' ').slice(0, 200);
        const md = `---\ntitle: "${safeTitle}"\nurl: ${res.url}\ncrawled: ${new Date().toISOString()}\n---\n\n${text}\n`;
        fs.writeFileSync(path.join(tmpDir, slugFor(res.url)), md);
        pages.push({ url: res.url, title: safeTitle, chars: text.length });
        onLog(`✓ ${res.url}`);
      }
      if (!/<meta[^>]+name=["']robots["'][^>]+content=["'][^"']*nofollow/i.test(res.text)) {
        for (const link of extractLinks(res.text, res.url)) {
          if (!seen.has(link) && new URL(link).origin === origin) {
            seen.add(link);
            queue.push(link);
          }
        }
      }
    } catch (err) {
      errors.push({ url, error: err.message });
      onLog(`✗ ${url}: ${err.message}`);
    }
    if (delayMs) await sleep(delayMs);
  }

  // Swap in the new crawl atomically so the bot never sees a half-written folder.
  if (pages.length > 0) {
    fs.rmSync(outDir, { recursive: true, force: true });
    fs.renameSync(tmpDir, outDir);
  } else {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
  return { origin, pages, errors };
}

module.exports = { crawlSite, extractLinks, extractSitemapUrls, mainContent, normalize, slugFor, safeFetch };
