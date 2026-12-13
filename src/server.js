#!/usr/bin/env node
'use strict';

const { loadConfig, validateConfig } = require('./config');
const { createLogger } = require('./logger');
const { createApp } = require('./app');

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

const app = createApp({ config, logger });
const server = app.listen(config.port, config.host, () => {
  logger.info('AI Chatbot is running', {
    url: `http://localhost:${config.port}`,
    provider: config.llm.provider,
    model: config.llm.model,
  });
});

// Optional automatic website crawling (CRAWL_URL).
if (config.crawl.url) {
  app.locals.runCrawl();
  if (config.crawl.intervalHours > 0) {
    setInterval(() => app.locals.runCrawl(), config.crawl.intervalHours * 3_600_000).unref();
  }
}

// Slowloris protection.
server.headersTimeout = 15_000;
server.requestTimeout = 60_000;

function shutdown(signal) {
  logger.info('shutting down', { signal });
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 10_000).unref();
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
