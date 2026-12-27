#!/usr/bin/env node
'use strict';

// Node marks its built-in SQLite as experimental and says so on every start.
// Hide only that notice.
const { emitWarning } = process;
process.emitWarning = (warning, ...rest) => {
  if (!String(warning).startsWith('SQLite is an experimental feature')) emitWarning.call(process, warning, ...rest);
};

const { loadConfig, validateConfig } = require('./config');
const { createLogger } = require('./logger');
const { createApp } = require('./app');

const HOUR = 3_600_000;

async function main() {
  const config = loadConfig();
  const logger = createLogger(config.logging.level);

  const errors = validateConfig(config);
  if (errors.length) {
    for (const e of errors) logger.error('config error', { error: e });
    process.exit(1);
  }
  if (config.security.allowedOrigins.length === 0) {
    logger.warn('ALLOWED_ORIGINS is empty: any website can use this bot. Set it before going live.');
  }

  let app;
  try {
    app = await createApp({ config, logger });
  } catch (err) {
    logger.error('could not start', { error: err.message });
    process.exit(1);
  }
  const { store, bots } = app.locals;

  const server = app.listen(config.port, config.host, (err) => {
    if (err) {
      logger.error('could not start', { error: err.message });
      process.exit(1);
    }
    logger.info('AI Chatbot is running', {
      url: `http://localhost:${config.port}`,
      dashboard: config.security.adminToken ? `http://localhost:${config.port}/admin/` : 'set ADMIN_TOKEN to enable',
      provider: config.llm.provider,
      model: config.llm.model,
      bots: bots.size,
    });
  });

  // Delete old records at startup and once a day.
  const purge = () => {
    try {
      const deleted = store.purge();
      if (deleted) logger.info('old records deleted', { deleted, retentionDays: config.storage.retentionDays });
    } catch (err) {
      logger.error('could not delete old records', { error: err.message });
    }
  };
  purge();
  setInterval(purge, 24 * HOUR).unref();

  // Optional automatic website crawling (CRAWL_URL), one site at a time.
  const crawlAll = async () => {
    for (const bot of bots.values()) if (bot.config.crawl.url) await bot.crawl();
  };
  crawlAll();
  if (config.crawl.intervalHours > 0) setInterval(crawlAll, config.crawl.intervalHours * HOUR).unref();

  // Slowloris protection.
  server.headersTimeout = 15_000;
  server.requestTimeout = 60_000;

  function shutdown(signal) {
    logger.info('shutting down', { signal });
    server.close(() => {
      store.close();
      process.exit(0);
    });
    server.closeIdleConnections();
    setTimeout(() => process.exit(1), 10_000).unref();
  }
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main();
