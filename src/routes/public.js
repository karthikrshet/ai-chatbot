'use strict';

const express = require('express');
const { rateLimit } = require('express-rate-limit');
const { corsMiddleware } = require('../security/cors');
const { DEFAULT_BOT } = require('../bots/registry');
const { toErrorResponse, fail } = require('./errors');

const CONVERSATION_ID = /^[\w-]{8,64}$/;
const MESSAGE_ID = /^[0-9a-f-]{36}$/;

/** Page address without query or fragment, which can hold personal data. */
function cleanPage(value) {
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) ? (url.origin + url.pathname).slice(0, 500) : null;
  } catch {
    return null;
  }
}

/** The API the widget talks to. */
function createPublicRoutes({ bots, config, store, handoff, logger, metrics }) {
  const api = express.Router();
  const { security } = config;

  // The bot is picked by query string because CORS preflights have no body.
  api.use((req, res, next) => {
    const id = req.query.bot === undefined ? DEFAULT_BOT : String(req.query.bot);
    req.bot = bots.get(id);
    if (!req.bot) return fail(res, 404, 'unknown_bot', 'This chatbot does not exist.');
    return corsMiddleware(req.bot.config.security.allowedOrigins)(req, res, next);
  });
  // Eight turns of history with long answers need about 40 KB.
  api.use(express.json({ limit: '64kb', strict: true }));

  const limiter = (windowMs, limit, options) =>
    rateLimit({
      ...options,
      windowMs,
      limit,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
      handler: (req, res) => fail(res, 429, 'rate_limited', 'Too many messages. Please wait a moment.'),
    });

  const visitor = (req) => ({
    conversation: CONVERSATION_ID.test(req.body?.conversation) ? req.body.conversation : undefined,
    page: cleanPage(req.body?.page),
  });

  api.get('/config', (req, res) => {
    const { bot, widget } = req.bot.config;
    res.setHeader('Cache-Control', 'public, max-age=60');
    res.json({
      name: bot.name,
      siteName: bot.siteName,
      features: { contact: config.handoff.enabled, feedback: store.mode !== 'off' },
      widget,
    });
  });

  api.post('/chat', limiter(security.rateLimitWindowMs, security.rateLimitMax), async (req, res, next) => {
    const wantsStream = req.body?.stream === true || String(req.headers.accept || '').includes('text/event-stream');
    const controller = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) controller.abort();
    });
    const options = { signal: controller.signal, requestId: req.id, ...visitor(req) };
    const finished = (result) => metrics.count(result.blocked ? 'blocked' : result.answered ? 'answered' : 'unanswered');

    if (!wantsStream) {
      try {
        const result = await req.bot.chat(req.body, options);
        finished(result);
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
      const result = await req.bot.chat(req.body, { ...options, onToken: (t) => send('token', { t }) });
      finished(result);
      send('done', result);
    } catch (err) {
      if (!controller.signal.aborted) {
        const { status, body } = toErrorResponse(err, logger, req);
        metrics.count('error');
        send('error', { ...body.error, status });
      }
    }
    return res.end();
  });

  api.post('/feedback', limiter(60_000, 30), (req, res) => {
    const { id, rating } = req.body || {};
    if (!MESSAGE_ID.test(id) || ![1, -1, 0].includes(rating)) return fail(res, 400, 'invalid_feedback', 'Invalid feedback.');
    if (!store.rate(id, rating || null)) return fail(res, 404, 'not_found', 'Message not found.');
    return res.json({ status: 'ok' });
  });

  api.post('/contact', limiter(3_600_000, 5, { skipFailedRequests: true }), async (req, res, next) => {
    if (!config.handoff.enabled) return fail(res, 404, 'contact_disabled', 'Contact requests are not enabled.');
    try {
      await handoff.submit(req.body, { ...visitor(req), bot: req.bot.id, siteName: req.bot.config.bot.siteName });
      return res.status(201).json({ status: 'received' });
    } catch (err) {
      return next(err);
    }
  });

  return api;
}

module.exports = { createPublicRoutes, cleanPage };
