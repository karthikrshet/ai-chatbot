'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const express = require('express');
const helmet = require('helmet');

const { loadConfig } = require('./config');
const { createLogger } = require('./logger');
const { createProvider } = require('./llm');
const { createEmbedder } = require('./knowledge/embeddings');
const { createStore } = require('./storage/store');
const { createBudget } = require('./chat/budget');
const { createWebhook } = require('./handoff/webhook');
const { createHandoff } = require('./handoff/leads');
const { readBots, createBot, DEFAULT_BOT } = require('./bots/registry');
const { createMetrics } = require('./metrics');
const { createPublicRoutes } = require('./routes/public');
const { createAdminRoutes, createAdminAuth } = require('./routes/admin');
const { toErrorResponse, fail } = require('./routes/errors');

const PUBLIC_DIR = path.join(__dirname, '..', 'public');

/** Create the Express app. Everything is injectable for tests. */
async function createApp(options = {}) {
  const config = options.config || loadConfig();
  const logger = options.logger || createLogger(config.logging.level);
  const provider = options.provider || createProvider(config, logger);
  const embedder = options.embedder || createEmbedder(config.embeddings);
  const store = options.store || createStore(config.storage);
  const production = config.env === 'production';

  const midnight = new Date().setUTCHours(0, 0, 0, 0);
  const budget = createBudget({ limit: config.security.dailyLimit, used: store.llmCallsSince(midnight) });
  const webhook = createWebhook({ url: config.handoff.webhookUrl, secret: config.handoff.webhookSecret }, logger);
  const metrics = createMetrics();

  const bots = new Map();
  for (const [id, botConfig] of readBots(config)) {
    bots.set(id, await createBot(id, botConfig, { provider, store, budget, embedder, logger }));
  }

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
          // Would break the demo when it is opened over plain http on a local network.
          ...(production ? {} : { 'upgrade-insecure-requests': null }),
        },
      },
      // The widget script must be loadable from other origins.
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  // ---------- Pages and assets ----------
  app.get('/health', (req, res) => {
    res.json({ status: 'ok', provider: provider.name, chunks: bots.get(DEFAULT_BOT).knowledge.index.size });
  });

  // Kept in memory: this is the busiest address, loaded on every page view.
  const widget = fs.readFileSync(path.join(PUBLIC_DIR, 'widget.js'));
  app.get('/widget.js', (req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.type('text/javascript').send(widget);
  });

  const auth = createAdminAuth(config.security.adminToken);
  if (config.security.adminToken) {
    // The Setup page shows the real widget in a frame: allow that one page.
    app.get('/admin/preview.html', (req, res, next) => {
      res.setHeader('Content-Security-Policy', res.getHeader('Content-Security-Policy').replace("frame-ancestors 'none'", "frame-ancestors 'self'"));
      next();
    });
    app.use('/admin', express.static(path.join(PUBLIC_DIR, 'admin'), { maxAge: 0 }));
    app.get('/metrics', auth, (req, res) => res.type('text/plain').send(metrics.render({ budget, bots })));
  } else {
    app.use('/admin', (req, res) => fail(res, 404, 'admin_disabled', 'Set ADMIN_TOKEN to enable the dashboard.'));
  }

  if (!production || process.env.SERVE_DEMO === 'true') {
    app.use(express.static(PUBLIC_DIR, { index: 'demo.html', maxAge: 0 }));
  }

  // ---------- API ----------
  app.use('/api/admin', createAdminRoutes({ bots, config, store, auth, budget, provider }));
  app.use('/api', createPublicRoutes({ bots, config, store, handoff: createHandoff({ store, webhook }), logger, metrics }));

  app.use((req, res) => fail(res, 404, 'not_found', 'Not found'));

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    const { status, body } = toErrorResponse(err, logger, req);
    if (req.path === '/api/chat' && status >= 500) metrics.count('error');
    res.status(status).json(body);
  });

  app.locals.config = config;
  app.locals.store = store;
  app.locals.bots = bots;
  return app;
}

module.exports = { createApp };
