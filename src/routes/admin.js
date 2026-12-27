'use strict';

const crypto = require('node:crypto');
const express = require('express');
const { rateLimit } = require('express-rate-limit');
const { DEFAULT_BOT } = require('../bots/registry');
const { saveManaged, readManaged, deleteManaged, MANAGED } = require('../content-files');
const { parseFrontMatter } = require('../knowledge/loader');
const { fail } = require('./errors');

function safeEqual(a, b) {
  const digest = (v) => crypto.createHash('sha256').update(String(v)).digest();
  return crypto.timingSafeEqual(digest(a), digest(b));
}

/** Quote a CSV value, and stop spreadsheets from running it as a formula. */
function csvCell(value) {
  let s = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

/** Bearer-token check. Repeated wrong tokens are slowed down per address. */
function createAdminAuth(token) {
  const attempts = rateLimit({
    windowMs: 15 * 60_000,
    limit: 10,
    skipSuccessfulRequests: true,
    requestWasSuccessful: (req, res) => res.statusCode !== 401,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (req, res) => fail(res, 429, 'rate_limited', 'Too many failed attempts. Try again in 15 minutes.'),
  });
  const check = (req, res, next) => {
    const given = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    if (!token || !safeEqual(given, token)) return fail(res, 401, 'unauthorized', 'Unauthorized');
    res.setHeader('Cache-Control', 'no-store');
    return next();
  };
  return [attempts, check];
}

/**
 * Dashboard API. No CORS headers are sent, so other websites cannot call it
 * from a browser even if they somehow had the token.
 */
function createAdminRoutes({ bots, config, store, auth, budget, provider }) {
  const admin = express.Router();
  admin.use(auth);
  admin.use(express.json({ limit: '512kb', strict: true }));
  admin.use((req, res, next) => {
    req.bot = bots.get(req.query.bot === undefined ? DEFAULT_BOT : String(req.query.bot));
    return req.bot ? next() : fail(res, 404, 'unknown_bot', 'This chatbot does not exist.');
  });
  const days = (req) => Math.min(Math.max(Number.parseInt(req.query.days, 10) || 30, 1), 365);
  const contentDir = (req) => req.bot.config.content.dir;

  admin.get('/overview', (req, res) => {
    res.json({
      bots: [...bots.values()].map((b) => ({ id: b.id, siteName: b.config.bot.siteName })),
      provider: { name: provider.name, model: config.llm.model, fallback: config.llm.fallback?.provider || null },
      semanticSearch: req.bot.knowledge.retriever.semantic,
      budget: { used: budget.used, limit: budget.limit },
      contact: config.handoff.enabled,
      waiting: store.unanswered(req.bot.id, days(req)).length,
      stats: store.stats(req.bot.id, days(req)),
    });
  });

  // ---------- Questions the bot could not answer ----------
  admin.get('/questions', (req, res) => res.json({ mode: store.mode, questions: store.unanswered(req.bot.id, days(req)) }));

  admin.post('/questions/answer', async (req, res) => {
    const { question, answer, url } = req.body || {};
    const source = saveManaged(contentDir(req), { title: question, text: answer, url });
    await req.bot.reload();
    store.resolveQuestion(req.bot.id, question);
    res.status(201).json({ source });
  });

  admin.post('/questions/dismiss', (req, res) => {
    res.json({ updated: store.resolveQuestion(req.bot.id, String(req.body?.question || '')) });
  });

  // ---------- Conversations ----------
  admin.get('/conversations', (req, res) => {
    const before = Number.parseInt(req.query.before, 10) || undefined;
    res.json({ mode: store.mode, conversations: store.conversations(req.bot.id, { before }) });
  });
  admin.get('/conversations/:id', (req, res) => res.json({ messages: store.conversation(req.bot.id, req.params.id) }));
  admin.delete('/conversations/:id', (req, res) => res.json({ deleted: store.deleteConversation(req.bot.id, req.params.id) }));

  // ---------- Contact requests ----------
  admin.get('/leads', (req, res) => res.json({ enabled: config.handoff.enabled, leads: store.leads(req.bot.id) }));
  admin.get('/leads.csv', (req, res) => {
    const columns = ['createdAt', 'status', 'name', 'email', 'message', 'page'];
    const rows = store.leads(req.bot.id, 10_000).map((l) => ({ ...l, createdAt: new Date(l.createdAt).toISOString() }));
    const csv = [columns.join(','), ...rows.map((r) => columns.map((c) => csvCell(r[c])).join(','))].join('\r\n');
    res.setHeader('Content-Disposition', 'attachment; filename="contacts.csv"');
    // The byte order mark makes Excel read accents and Hindi correctly.
    res.type('text/csv').send(`\uFEFF${csv}`);
  });
  admin.patch('/leads/:id', (req, res) => {
    if (!['new', 'done'].includes(req.body?.status)) return fail(res, 400, 'invalid_status', 'Status must be new or done.');
    if (!store.setLeadStatus(req.bot.id, req.params.id, req.body.status)) return fail(res, 404, 'not_found', 'Not found');
    return res.json({ status: req.body.status });
  });
  admin.delete('/leads/:id', (req, res) =>
    store.deleteLead(req.bot.id, req.params.id) ? res.json({ status: 'deleted' }) : fail(res, 404, 'not_found', 'Not found')
  );

  // ---------- Content ----------
  admin.get('/content', (req, res) => {
    const { report } = req.bot.knowledge;
    res.json({
      ...report,
      sources: report.sources.map((s) => ({ ...s, editable: s.source.startsWith(`${MANAGED}/`) })),
      crawlUrl: req.bot.config.crawl.url || null,
      crawling: req.bot.crawling,
    });
  });
  admin.get('/content/file', (req, res) => {
    const raw = readManaged(contentDir(req), req.query.source);
    if (raw === null) return fail(res, 404, 'not_found', 'Not found');
    const { meta, body } = parseFrontMatter(raw);
    return res.json({ title: meta.title, url: meta.url || '', text: body.replace(/^\s*#\s.*\n+/, '').trim() });
  });
  admin.post('/content', async (req, res) => {
    const source = saveManaged(contentDir(req), req.body || {});
    // Renaming a page creates a new file, so remove the one it replaces.
    if (req.body.replaces && req.body.replaces !== source) deleteManaged(contentDir(req), req.body.replaces);
    await req.bot.reload();
    res.status(201).json({ source });
  });
  admin.delete('/content', async (req, res) => {
    if (!deleteManaged(contentDir(req), req.query.source)) return fail(res, 404, 'not_found', 'Not found');
    await req.bot.reload();
    return res.json({ status: 'deleted' });
  });
  admin.get('/search', async (req, res) => {
    const { topK, minScore } = req.bot.config.content;
    res.json({ results: await req.bot.knowledge.retriever.search(String(req.query.q || '').slice(0, 500), { topK, minScore }) });
  });

  // The bot's real answer, without adding to the statistics.
  admin.post('/try', async (req, res) => {
    const { topK, minScore } = req.bot.config.content;
    const { reply, answered, blocked } = await req.bot.chat({ message: req.body?.message }, { record: false, requestId: req.id });
    const passages = blocked ? [] : await req.bot.knowledge.retriever.search(req.body.message, { topK, minScore });
    res.json({ reply, answered, blocked, passages });
  });

  admin.post('/reload', async (req, res) => res.json({ status: 'reloaded', ...(await req.bot.reload()) }));
  admin.post('/crawl', async (req, res) => {
    if (!req.bot.config.crawl.url) return fail(res, 400, 'crawl_disabled', 'Set CRAWL_URL first.');
    return res.json(await req.bot.crawl());
  });

  return admin;
}

module.exports = { createAdminRoutes, createAdminAuth, csvCell };
