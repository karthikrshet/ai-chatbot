'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { crawlSite, extractLinks, normalize, mainContent } = require('../src/crawler/crawl');
const { parseRobots } = require('../src/crawler/robots');
const { assertPublicUrl, guardedLookup, isPrivateIP } = require('../src/crawler/ssrf');
const { buildKnowledgeBase } = require('../src/knowledge/loader');

const PAGES = {
  '/': '<html><head><title>Home</title></head><body><nav><a href="/about">About</a><a href="/private/x">Private</a><a href="https://other.example/">Other</a></nav><main><h1>Welcome</h1><p>Acme builds solar powered bicycle lights that last for 40 hours on a single charge.</p><a href="/pricing?utm_source=x">Pricing</a></main></body></html>',
  '/about': '<html><head><title>About</title></head><body><main><h1>About Acme</h1><p>Acme was founded in 2019 in Lisbon and ships to 30 countries worldwide from our own warehouse.</p></main></body></html>',
  '/pricing': '<html><head><title>Pricing</title></head><body><main><h1>Pricing</h1><p>The Acme Beam light costs 49 euros and includes a two year warranty against defects.</p><a href="/old">old</a></main></body></html>',
  '/old': { redirect: '/about' },
  '/private/x': '<html><body><main><p>This page is disallowed by robots.txt and must never be crawled by the bot.</p></main></body></html>',
  '/noindex': '<html><head><meta name="robots" content="noindex"></head><body><main><p>Hidden page that should not be indexed because of the noindex meta tag here.</p></main></body></html>',
  '/robots.txt': { type: 'text/plain', body: 'User-agent: *\nDisallow: /private/\n' },
  '/sitemap.xml': { type: 'application/xml', body: '<urlset><url><loc>http://HOST/noindex</loc></url></urlset>' },
};

function startSite() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const host = `127.0.0.1:${server.address().port}`;
      const page = PAGES[new URL(req.url, 'http://x').pathname];
      if (!page) return res.writeHead(404).end('nope');
      if (page.redirect) return res.writeHead(301, { location: page.redirect }).end();
      if (page.type) return res.writeHead(200, { 'content-type': page.type }).end(page.body.replace('HOST', host));
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(page);
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, url: `http://127.0.0.1:${server.address().port}` }));
  });
}

test('crawls same-origin pages, respects robots.txt and noindex', async () => {
  const { server, url } = await startSite();
  const outDir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'crawl-')), '_crawled');
  try {
    const result = await crawlSite(url + '/', { outDir, delayMs: 0, allowPrivate: true });
    const crawled = result.pages.map((p) => new URL(p.url).pathname).sort();
    assert.deepEqual(crawled, ['/', '/about', '/pricing']);
    const files = fs.readdirSync(outDir);
    assert.equal(files.length, 3);
    const { index } = buildKnowledgeBase({ dir: outDir, chunkSize: 900, chunkOverlap: 100 });
    const hit = index.search('how much does the beam light cost')[0];
    assert.equal(hit.title, 'Pricing');
    assert.equal(hit.url, `${url}/pricing`);
  } finally {
    server.close();
  }
});

test('respects maxPages', async () => {
  const { server, url } = await startSite();
  const outDir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'crawl-')), '_crawled');
  try {
    const result = await crawlSite(url, { outDir, delayMs: 0, allowPrivate: true, maxPages: 1 });
    assert.equal(result.pages.length, 1);
  } finally {
    server.close();
  }
});

test('refuses private addresses unless allowed (SSRF)', async () => {
  await assert.rejects(() => assertPublicUrl('http://127.0.0.1/'), /private/);
  await assert.rejects(() => assertPublicUrl('http://169.254.169.254/latest/meta-data'), /private/);
  await assert.rejects(() => assertPublicUrl('http://[::1]/'), /private/);
  await assert.rejects(() => assertPublicUrl('file:///etc/passwd'), /protocol/);
  await assert.rejects(() => assertPublicUrl('http://user:pass@example.com/'), /credentials/);
  await assert.doesNotReject(() => assertPublicUrl('http://127.0.0.1/', { allowPrivate: true }));
});

test('refuses IPv4-mapped IPv6 loopback in URLs', async () => {
  await assert.rejects(() => assertPublicUrl('http://[::ffff:127.0.0.1]/'), /private/);
});

test('the socket lookup itself refuses private addresses (DNS rebinding)', async () => {
  await assert.rejects(
    new Promise((resolve, reject) => guardedLookup('localhost', {}, (err, a) => (err ? reject(err) : resolve(a)))),
    /private/
  );
});

test('follows sitemap indexes to nested sitemaps', async () => {
  const text = '<main><p>Orphan page that is only listed in a nested sitemap, never linked from another page.</p></main>';
  const site = http.createServer((req, res) => {
    const base = `http://127.0.0.1:${site.address().port}`;
    if (req.url === '/sitemap.xml') return res.end(`<sitemapindex><sitemap><loc>${base}/pages.xml</loc></sitemap></sitemapindex>`);
    if (req.url === '/pages.xml') return res.end(`<urlset><url><loc>${base}/orphan</loc></url></urlset>`);
    if (req.url === '/orphan') return res.writeHead(200, { 'content-type': 'text/html' }).end(text);
    return res.writeHead(404).end();
  });
  await new Promise((r) => site.listen(0, '127.0.0.1', r));
  const outDir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'crawl-')), '_crawled');
  try {
    const { pages } = await crawlSite(`http://127.0.0.1:${site.address().port}`, { outDir, delayMs: 0, allowPrivate: true });
    assert.deepEqual(pages.map((p) => new URL(p.url).pathname), ['/orphan']);
  } finally {
    site.close();
  }
});

test('isPrivateIP covers common ranges', () => {
  for (const ip of ['10.1.2.3', '172.20.0.1', '192.168.1.1', '127.0.0.1', '0.0.0.0', '::ffff:10.0.0.1', '::ffff:7f00:1', '0:0:0:0:0:ffff:a9fe:a9fe', '64:ff9b::7f00:1', '2002:7f00:1::', 'fd00::1', 'fe80::1']) {
    assert.equal(isPrivateIP(ip), true, ip);
  }
  for (const ip of ['8.8.8.8', '1.1.1.1', '2606:4700::1111']) assert.equal(isPrivateIP(ip), false, ip);
});

test('robots.txt parsing', () => {
  const r = parseRobots('User-agent: *\nDisallow: /admin\nAllow: /admin/public\nDisallow: /*.pdf$\nSitemap: https://a.example/s.xml');
  assert.equal(r.isAllowed('/admin/x'), false);
  assert.equal(r.isAllowed('/admin/public/page'), true);
  assert.equal(r.isAllowed('/file.pdf'), false);
  assert.equal(r.isAllowed('/blog'), true);
  assert.deepEqual(r.sitemaps, ['https://a.example/s.xml']);
});

test('link extraction normalizes and drops tracking params', () => {
  const links = extractLinks('<a href="/a?utm_source=x&id=2#top">a</a><a href="mailto:x@y">m</a><a rel="nofollow" href="/n">n</a>', 'https://s.example/');
  assert.deepEqual(links, ['https://s.example/a?id=2']);
  assert.equal(normalize('javascript:alert(1)', 'https://s.example'), null);
});

test('mainContent strips nav and footer boilerplate', () => {
  const html = '<body><nav>Menu</nav><main><p>Body</p><footer>Foot</footer></main></body>';
  assert.ok(!mainContent(html).includes('Menu'));
  assert.ok(!mainContent(html).includes('Foot'));
});
