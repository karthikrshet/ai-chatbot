'use strict';

const path = require('node:path');
const crypto = require('node:crypto');
const express = require('express');
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');

const { loadConfig } = require('./config');
const { createLogger } = require('./logger');
const { buildKnowledgeBase } = require('./knowledge/loader');
const { createProvider } = require('./llm');
const { createChatService } = require('./chat/service');
const { corsMiddleware } = require('./security/cors');
const { InputError } = require('./security/sanitize');
const { crawlSite } = require('./crawler/crawl');

const PUBLIC_DIR = path.join(__dirname, '..', 'public');

function safeEqual(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

/**
 * Create the Express app. Everything is injectable for tests.
 */
function createApp(options = {}) {
  const config = options.config || loadConfig();
  const logger = options.logger || createLogger(config.logging.level);
  const provider = options.provider || createProvider(config);

  let kb = buildKnowledgeBase(config.content, logger);
  logger.info('knowledge base loaded', { files: kb.report.files, chunks: kb.report.chunks });
  const service = createChatService({ config, provider, getIndex: () => kb.index, logger });

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxy);

  app.use((req, res, next) => {
    req.id = crypto.randomUUID();
    res.setHeader('X-Request-Id', req.id);
    next();
  });

  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: true,
        directives: {
          'script-src': ["'self'"],
          'style-src': ["'self'", "'unsafe-inline'"],
          'img-src': ["'self'", 'data:'],
          'connect-src': ["'self'"],
          'frame-ancestors': ["'none'"],
        },
      },
      // The widget script must be loadable from other origins.
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  // ---------- Public, static ----------
  app.get('/health', (req, res) => {
    res.json({ status: 'ok', provider: provider.name, chunks: kb.index.size });
  });

  app.get('/widget.js', (req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.sendFile(path.join(PUBLIC_DIR, 'widget.js'));
  });

  if (config.env !== 'production' || process.env.SERVE_DEMO === 'true') {
    app.use(express.static(PUBLIC_DIR, { index: 'demo.html', maxAge: 0 }));
  }

  // ---------- API ----------
  const api = express.Router();
  api.use(corsMiddleware(config.security.allowedOrigins));
  api.use(express.json({ limit: '16kb', strict: true }));

  api.get('/config', (req, res) => {
    res.json({ name: config.bot.name, siteName: config.bot.siteName });
  });

  const limiter = rateLimit({
    windowMs: config.security.rateLimitWindowMs,
    limit: config.security.rateLimitMax,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (req, res) =>
      res.status(429).json({ error: { code: 'rate_limited', message: 'Too many messages. Please wait a moment.' } }),
  });

  api.post('/chat', limiter, async (req, res, next) => {
    const wantsStream = req.body?.stream === true || String(req.headers.accept || '').includes('text/event-stream');
    const controller = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) controller.abort();
    });

    if (!wantsStream) {
      try {
        const result = await service.chat(req.body, { signal: controller.signal, requestId: req.id });
        return res.json(result);
      } catch (err) {
        return next(err);
      }
    }

    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();
    const send = (event, data) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);

    try {
      const result = await service.chat(req.body, {
        signal: controller.signal,
        requestId: req.id,
        onToken: (t) => send('token', { t }),
      });
      send('done', result);
    } catch (err) {
      const { status, body } = toErrorResponse(err, logger, req);
      send('error', { ...body.error, status });
    }
    res.end();
  });

  api.post('/admin/reload', (req, res) => {
    const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    if (!config.security.adminToken || !safeEqual(token, config.security.adminToken)) {
      return res.status(401).json({ error: { code: 'unauthorized', message: 'Unauthorized' } });
    }
    kb = buildKnowledgeBase(config.content, logger);
    res.json({ status: 'reloaded', ...kb.report });
  });

  let crawling = null;
  async function runCrawl() {
    if (!config.crawl.url) return { status: 'disabled' };
    if (crawling) return crawling;
    crawling = (async () => {
      const started = Date.now();
      logger.info('crawl started', { url: config.crawl.url });
      try {
        const result = await crawlSite(config.crawl.url, {
          outDir: config.crawl.outDir,
          maxPages: config.crawl.maxPages,
          delayMs: config.crawl.delayMs,
          include: config.crawl.include,
          exclude: config.crawl.exclude,
          allowPrivate: config.crawl.allowPrivate,
        });
        kb = buildKnowledgeBase(config.content, logger);
        const summary = { status: 'ok', pages: result.pages.length, errors: result.errors.length, chunks: kb.index.size, ms: Date.now() - started };
        logger.info('crawl finished', summary);
        return summary;
      } catch (err) {
        logger.error('crawl failed', { error: err.message });
        return { status: 'error', error: err.message };
      } finally {
        crawling = null;
      }
    })();
    return crawling;
  }

  api.post('/admin/crawl', async (req, res) => {
    const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    if (!config.security.adminToken || !safeEqual(token, config.security.adminToken)) {
      return res.status(401).json({ error: { code: 'unauthorized', message: 'Unauthorized' } });
    }
    if (!config.crawl.url) return res.status(400).json({ error: { code: 'crawl_disabled', message: 'Set CRAWL_URL first.' } });
    res.json(await runCrawl());
  });

  app.use('/api', api);

  app.use((req, res) => res.status(404).json({ error: { code: 'not_found', message: 'Not found' } }));

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    const { status, body } = toErrorResponse(err, logger, req);
    res.status(status).json(body);
  });

  app.locals.config = config;
  app.locals.runCrawl = runCrawl;
  app.locals.reload = () => {
    kb = buildKnowledgeBase(config.content, logger);
    return kb.report;
  };
  return app;
}

function toErrorResponse(err, logger, req) {
  if (err instanceof InputError) {
    return { status: 400, body: { error: { code: err.code, message: err.message } } };
  }
  if (err?.type === 'entity.too.large') {
    return { status: 413, body: { error: { code: 'payload_too_large', message: 'Request is too large.' } } };
  }
  if (err?.type === 'entity.parse.failed') {
    return { status: 400, body: { error: { code: 'invalid_json', message: 'Invalid JSON body.' } } };
  }
  if (err?.name === 'TimeoutError' || err?.name === 'AbortError') {
    return { status: 504, body: { error: { code: 'timeout', message: 'The assistant took too long. Please try again.' } } };
  }
  logger.error('request failed', { requestId: req?.id, error: err?.message, detail: err?.detail });
  return {
    status: 502,
    body: { error: { code: 'upstream_error', message: 'The assistant is unavailable right now. Please try again.' } },
  };
}

module.exports = { createApp };
