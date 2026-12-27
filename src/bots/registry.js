'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { loadKnowledge } = require('../knowledge/loader');
const { createChatService } = require('../chat/service');
const { crawlSite } = require('../crawler/crawl');

const DEFAULT_BOT = 'default';
const BOT_ID = /^[a-z0-9][a-z0-9-]{0,39}$/;
const FIELDS = new Set(['id', 'name', 'siteName', 'persona', 'fallback', 'language', 'contentDir', 'allowedOrigins', 'crawlUrl', 'widget']);

/** Settings of one bot: the environment's values with its own on top. */
function botConfig(base, entry, baseDir) {
  const dir = path.resolve(baseDir, entry.contentDir);
  const bot = { ...base.bot };
  for (const key of ['name', 'siteName', 'persona', 'fallback', 'language']) if (entry[key]) bot[key] = String(entry[key]);
  return {
    ...base,
    bot,
    content: { ...base.content, dir },
    security: { ...base.security, allowedOrigins: entry.allowedOrigins || base.security.allowedOrigins },
    crawl: { ...base.crawl, url: entry.crawlUrl || '', outDir: path.join(dir, '_crawled') },
    widget: entry.widget || {},
  };
}

/**
 * Bots served by this server: the default one from the environment, plus any
 * listed in BOTS_FILE. Mistakes fail at startup rather than in front of visitors.
 */
function readBots(config) {
  const bots = new Map([[DEFAULT_BOT, { ...config, widget: config.widget || {} }]]);
  if (!config.botsFile) return bots;
  let entries;
  try {
    entries = JSON.parse(fs.readFileSync(config.botsFile, 'utf8'));
  } catch (err) {
    throw new Error(`BOTS_FILE could not be read: ${err.message}`);
  }
  if (!Array.isArray(entries)) throw new Error('BOTS_FILE must contain a JSON array of bots');
  for (const entry of entries) {
    if (!BOT_ID.test(entry?.id || '')) throw new Error(`BOTS_FILE: invalid id "${entry?.id}" (use a-z, 0-9 and dashes)`);
    if (bots.has(entry.id)) throw new Error(`BOTS_FILE: duplicate id "${entry.id}"`);
    if (typeof entry.contentDir !== 'string') throw new Error(`BOTS_FILE: "${entry.id}" needs a contentDir`);
    if (entry.allowedOrigins !== undefined && !Array.isArray(entry.allowedOrigins)) throw new Error(`BOTS_FILE: "${entry.id}" allowedOrigins must be a list`);
    const unknown = Object.keys(entry).filter((k) => !FIELDS.has(k));
    if (unknown.length) throw new Error(`BOTS_FILE: "${entry.id}" has unknown settings: ${unknown.join(', ')}`);
    bots.set(entry.id, botConfig(config, entry, path.dirname(config.botsFile)));
  }
  return bots;
}

/** One running bot: its knowledge, chat service and crawler. */
async function createBot(id, config, { provider, store, budget, embedder, logger }) {
  const log = {
    debug: (m, f) => logger.debug(m, { bot: id, ...f }),
    info: (m, f) => logger.info(m, { bot: id, ...f }),
    warn: (m, f) => logger.warn(m, { bot: id, ...f }),
    error: (m, f) => logger.error(m, { bot: id, ...f }),
  };
  const load = () => loadKnowledge(config.content, { embedder, store, logger: log });
  let knowledge = await load();
  log.info('knowledge base loaded', { files: knowledge.report.files, chunks: knowledge.report.chunks });

  const service = createChatService({ id, config, provider, getRetriever: () => knowledge.retriever, store, budget, logger: log });

  // Reloads run one after another so an older one can never win over a newer one.
  let queue = Promise.resolve();
  function reload() {
    const next = queue.then(async () => {
      knowledge = await load();
      service.clearCache();
      return knowledge.report;
    });
    queue = next.catch(() => {});
    return next;
  }

  let crawling = null;
  async function crawl() {
    if (!config.crawl.url) return { status: 'disabled' };
    crawling ??= (async () => {
      const started = Date.now();
      log.info('crawl started', { url: config.crawl.url });
      try {
        const { pages, errors } = await crawlSite(config.crawl.url, config.crawl);
        await reload();
        const summary = { status: 'ok', pages: pages.length, errors: errors.length, chunks: knowledge.index.size, ms: Date.now() - started };
        log.info('crawl finished', summary);
        return summary;
      } catch (err) {
        log.error('crawl failed', { error: err.message });
        return { status: 'error', error: err.message };
      } finally {
        crawling = null;
      }
    })();
    return crawling;
  }

  return {
    id,
    config,
    chat: service.chat,
    reload,
    crawl,
    get crawling() {
      return Boolean(crawling);
    },
    get knowledge() {
      return knowledge;
    },
  };
}

module.exports = { readBots, createBot, DEFAULT_BOT };
