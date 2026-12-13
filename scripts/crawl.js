#!/usr/bin/env node
'use strict';

/**
 * Crawl your website into the knowledge base.
 *
 *   npm run crawl -- https://www.example.com
 *   npm run crawl -- https://www.example.com --max 200 --include /docs,/help --exclude /blog
 *
 * Pages are saved as Markdown in content/_crawled (or CRAWL_OUT_DIR). Restart
 * the server or call POST /api/admin/reload afterwards.
 */
const { loadConfig } = require('../src/config');
const { crawlSite } = require('../src/crawler/crawl');

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i !== -1 ? process.argv[i + 1] : fallback;
}

(async () => {
  const config = loadConfig();
  const url = process.argv.slice(2).find((a) => /^https?:\/\//i.test(a)) || config.crawl.url;
  if (!url) {
    console.error('Usage: npm run crawl -- https://www.your-site.com [--max 50] [--include /docs] [--exclude /blog]');
    process.exit(1);
  }
  const split = (v) => (v ? v.split(',').map((s) => s.trim()).filter(Boolean) : []);
  console.log(`\n🕷  Crawling ${url}\n`);
  const result = await crawlSite(url, {
    outDir: arg('out', config.crawl.outDir),
    maxPages: Number(arg('max', config.crawl.maxPages)),
    delayMs: Number(arg('delay', config.crawl.delayMs)),
    include: split(arg('include')) .length ? split(arg('include')) : config.crawl.include,
    exclude: split(arg('exclude')).length ? split(arg('exclude')) : config.crawl.exclude,
    allowPrivate: process.argv.includes('--allow-private') || config.crawl.allowPrivate,
    onLog: (m) => console.log('  ' + m),
  });
  console.log(`\n✅ Saved ${result.pages.length} page(s) to ${arg('out', config.crawl.outDir)}`);
  if (result.errors.length) console.log(`⚠️  ${result.errors.length} page(s) failed`);
  process.exit(result.pages.length ? 0 : 1);
})().catch((err) => {
  console.error(`\n❌ ${err.message}`);
  process.exit(1);
});
