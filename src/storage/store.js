'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { redactPII } = require('../security/pii');

const DAY = 86_400_000;

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS messages (
    id TEXT PRIMARY KEY,
    bot TEXT NOT NULL,
    conversation TEXT,
    created_at INTEGER NOT NULL,
    status TEXT NOT NULL,
    reason TEXT,
    question TEXT,
    answer TEXT,
    sources TEXT,
    page TEXT,
    latency_ms INTEGER,
    cached INTEGER NOT NULL DEFAULT 0,
    llm INTEGER NOT NULL DEFAULT 0,
    rating INTEGER,
    resolved INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX IF NOT EXISTS messages_time ON messages (bot, created_at);
  CREATE INDEX IF NOT EXISTS messages_conversation ON messages (conversation, created_at);
  CREATE TABLE IF NOT EXISTS leads (
    id TEXT PRIMARY KEY,
    bot TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'new',
    name TEXT,
    email TEXT NOT NULL,
    message TEXT NOT NULL,
    page TEXT,
    conversation TEXT
  );
  CREATE INDEX IF NOT EXISTS leads_time ON leads (bot, created_at);
  CREATE TABLE IF NOT EXISTS embeddings (
    key TEXT PRIMARY KEY,
    vector BLOB NOT NULL,
    used_at INTEGER NOT NULL
  );
`;

/**
 * SQLite storage using Node's built-in driver.
 *
 * mode "off"   - no chat records at all
 * mode "basic" - counts, timings and ratings only, never any message text
 * mode "full"  - also questions and answers, with personal data masked
 */
function createStore({ file = ':memory:', mode = 'basic', retentionDays = 90, now = Date.now } = {}) {
  // Loaded here so tools that need no storage do not touch SQLite.
  const { DatabaseSync } = require('node:sqlite');
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA busy_timeout = 3000; PRAGMA secure_delete = ON;');
  db.exec(SCHEMA);
  if (file !== ':memory:') fs.chmodSync(file, 0o600);

  const all = (sql, ...params) => db.prepare(sql).all(...params);
  const get = (sql, ...params) => db.prepare(sql).get(...params);
  const run = (sql, ...params) => Number(db.prepare(sql).run(...params).changes);
  const since = (days) => now() - days * DAY;

  const insertMessage = db.prepare(`INSERT INTO messages
    (id, bot, conversation, created_at, status, reason, question, answer, sources, page, latency_ms, cached, llm)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);

  return {
    mode,

    recordMessage(m) {
      if (mode === 'off') return;
      const full = mode === 'full';
      insertMessage.run(
        m.id,
        m.bot,
        full ? m.conversation || null : null,
        now(),
        m.status,
        m.reason || null,
        full && m.question ? redactPII(m.question) : null,
        full && m.answer ? redactPII(m.answer) : null,
        full ? JSON.stringify(m.sources || []) : null,
        full ? m.page || null : null,
        m.latencyMs ?? null,
        m.cached ? 1 : 0,
        m.llm ? 1 : 0
      );
    },

    rate(id, rating) {
      return run('UPDATE messages SET rating = ? WHERE id = ?', rating, id) > 0;
    },

    llmCallsSince(timestamp) {
      return get('SELECT COUNT(*) AS n FROM messages WHERE llm = 1 AND created_at >= ?', timestamp).n;
    },

    stats(bot, days = 30) {
      const totals = get(
        `SELECT COUNT(*) AS messages,
                COUNT(DISTINCT conversation) AS conversations,
                COALESCE(SUM(status = 'answered'), 0) AS answered,
                COALESCE(SUM(status = 'unanswered'), 0) AS unanswered,
                COALESCE(SUM(status = 'blocked'), 0) AS blocked,
                COALESCE(SUM(status = 'error'), 0) AS errors,
                COALESCE(SUM(cached), 0) AS cached,
                COALESCE(SUM(rating = 1), 0) AS helpful,
                COALESCE(SUM(rating = -1), 0) AS notHelpful
         FROM messages WHERE bot = ? AND created_at >= ?`,
        bot,
        since(days)
      );
      const latencies = all(
        "SELECT latency_ms AS ms FROM messages WHERE bot = ? AND created_at >= ? AND llm = 1 AND status = 'answered' ORDER BY latency_ms",
        bot,
        since(days)
      );
      const byDay = new Map(
        all(
          `SELECT date(created_at / 1000, 'unixepoch') AS day,
                  SUM(status = 'answered') AS answered,
                  SUM(status = 'unanswered') AS unanswered,
                  SUM(status = 'blocked') AS blocked
           FROM messages WHERE bot = ? AND created_at >= ? GROUP BY day`,
          bot,
          since(days)
        ).map((row) => [row.day, row])
      );
      const daily = [];
      for (let i = days - 1; i >= 0; i--) {
        const day = new Date(now() - i * DAY).toISOString().slice(0, 10);
        const row = byDay.get(day);
        daily.push({ day, answered: row?.answered ?? 0, unanswered: row?.unanswered ?? 0, blocked: row?.blocked ?? 0 });
      }
      return {
        mode,
        days,
        ...totals,
        medianLatencyMs: latencies.length ? latencies[Math.floor(latencies.length / 2)].ms : null,
        newLeads: get("SELECT COUNT(*) AS n FROM leads WHERE bot = ? AND status = 'new'", bot).n,
        daily,
      };
    },

    unanswered(bot, days = 30, limit = 100) {
      return all(
        `SELECT MIN(question) AS question, COUNT(*) AS count, MAX(created_at) AS lastAsked,
                SUM(status = 'answered') AS notHelpful
         FROM messages
         WHERE bot = ? AND created_at >= ? AND question IS NOT NULL AND resolved = 0
           AND (status = 'unanswered' OR rating = -1)
         GROUP BY lower(trim(question, ' ?!.')) ORDER BY count DESC, lastAsked DESC LIMIT ?`,
        bot,
        since(days),
        limit
      );
    },

    resolveQuestion(bot, question) {
      return run("UPDATE messages SET resolved = 1 WHERE bot = ? AND lower(trim(question, ' ?!.')) = lower(trim(?, ' ?!.'))", bot, question);
    },

    conversations(bot, { limit = 50, before = Number.MAX_SAFE_INTEGER } = {}) {
      return all(
        `SELECT conversation AS id, COUNT(*) AS messages, MIN(created_at) AS startedAt, MAX(created_at) AS updatedAt,
                SUM(status = 'unanswered') AS unanswered, SUM(status = 'blocked') AS blocked, MAX(page) AS page,
                (SELECT question FROM messages f WHERE f.conversation = m.conversation AND f.bot = m.bot ORDER BY created_at LIMIT 1) AS firstQuestion
         FROM messages m WHERE bot = ? AND conversation IS NOT NULL
         GROUP BY conversation HAVING updatedAt < ? ORDER BY updatedAt DESC LIMIT ?`,
        bot,
        before,
        limit
      );
    },

    conversation(bot, id) {
      return all(
        `SELECT id, created_at AS createdAt, status, reason, question, answer, sources, rating
         FROM messages WHERE bot = ? AND conversation = ? ORDER BY created_at, rowid`,
        bot,
        id
      ).map((m) => ({ ...m, sources: JSON.parse(m.sources || '[]') }));
    },

    /** Erase one visitor's chat and contact requests (privacy requests). */
    deleteConversation(bot, id) {
      return (
        run('DELETE FROM messages WHERE bot = ? AND conversation = ?', bot, id) +
        run('DELETE FROM leads WHERE bot = ? AND conversation = ?', bot, id)
      );
    },

    addLead(lead) {
      db.prepare('INSERT INTO leads (id, bot, created_at, name, email, message, page, conversation) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
        lead.id,
        lead.bot,
        now(),
        lead.name || null,
        lead.email,
        lead.message,
        lead.page || null,
        lead.conversation || null
      );
    },

    leads(bot, limit = 200) {
      return all(
        `SELECT id, created_at AS createdAt, status, name, email, message, page, conversation
         FROM leads WHERE bot = ? ORDER BY created_at DESC LIMIT ?`,
        bot,
        limit
      );
    },

    setLeadStatus(bot, id, status) {
      return run('UPDATE leads SET status = ? WHERE bot = ? AND id = ?', status, bot, id) > 0;
    },

    deleteLead(bot, id) {
      return run('DELETE FROM leads WHERE bot = ? AND id = ?', bot, id) > 0;
    },

    getVector(key) {
      const row = get('SELECT vector FROM embeddings WHERE key = ?', key);
      if (!row) return null;
      return new Float32Array(new Uint8Array(row.vector).buffer);
    },

    putVectors(entries) {
      const insert = db.prepare('INSERT OR REPLACE INTO embeddings (key, vector, used_at) VALUES (?, ?, ?)');
      db.exec('BEGIN');
      try {
        for (const [key, vector] of entries) insert.run(key, new Uint8Array(vector.buffer, vector.byteOffset, vector.byteLength), now());
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    },

    /** Delete everything older than the retention period (0 = keep forever). */
    purge() {
      if (!retentionDays) return 0;
      return run('DELETE FROM messages WHERE created_at < ?', since(retentionDays)) + run('DELETE FROM leads WHERE created_at < ?', since(retentionDays));
    },

    close() {
      db.close();
    },
  };
}

module.exports = { createStore };
