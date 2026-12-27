'use strict';

const crypto = require('node:crypto');
const { sanitizeInput } = require('../security/sanitize');
const { detectInjection } = require('../security/injection');
const { buildPrompt } = require('../security/prompt');
const { sanitizeOutput, checkLeak, collectAllowedUrls, safeStreamEnd } = require('../security/output');
const { sign, verifyHistory } = require('../security/history');
const { redactPII } = require('../security/pii');
const { createMockProvider } = require('../llm/mock');
const { createCache } = require('./cache');
const { smallTalk } = require('./smalltalk');

const HOLD_BACK = 48; // chars kept back while streaming so a leak can be caught before it is shown
const LEAKED = Symbol('leaked');

function refusalText(config) {
  return `I can only help with questions about ${config.bot.siteName}. What would you like to know?`;
}

/** Pages to show below an answer: only those that match about as well as the best one. */
function sourcesOf(contexts) {
  const unique = new Map();
  const best = Math.max(...contexts.map((c) => c.score ?? 0));
  for (const c of contexts) {
    if ((c.score ?? 0) < best * 0.6) continue;
    const key = c.url || c.source;
    if (!unique.has(key)) unique.set(key, { title: c.title, heading: c.heading || null, url: c.url || null });
  }
  return [...unique.values()].slice(0, 3);
}

/**
 * The chat pipeline:
 *   sanitize -> injection check -> small talk / cache -> verify history ->
 *   retrieve -> hardened prompt -> LLM (leak watch) -> output guard -> sign
 */
function createChatService({ id = 'default', config, provider, getRetriever, store = null, budget = null, logger }) {
  const sec = config.security;
  const cache = createCache(config.cache);
  // Used when the daily budget is spent: free answers quoted from the content.
  const offline = createMockProvider({ delayMs: 0, fallback: config.bot.fallback });

  async function retrieve(question, history, signal) {
    const { topK, minScore } = config.content;
    const retriever = getRetriever();
    const results = await retriever.search(question, { topK, minScore, signal });
    // Follow-up questions ("how much does it cost?") often need the topic of
    // the previous question to retrieve the right content.
    const previous = history.findLast((h) => h.role === 'user');
    if (results.length >= 2 || !previous) return results;
    const extra = await retriever.search(`${previous.content} ${question}`, { topK, minScore, signal });
    const seen = new Set(results.map((r) => r.id));
    return [...results, ...extra.filter((r) => !seen.has(r.id))].slice(0, topK);
  }

  /** Run the model, streaming only text that already passed the output guard. */
  async function generate(llm, request, { canary, allowedUrls, onToken }) {
    let raw = '';
    let shown = '';
    const emit = (clean) => {
      if (!onToken || clean.length <= shown.length || !clean.startsWith(shown)) return;
      onToken(clean.slice(shown.length));
      shown = clean;
    };
    for await (const delta of llm.stream(request)) {
      raw += delta;
      if (!checkLeak(raw, { canary }).ok) return LEAKED;
      const end = onToken ? safeStreamEnd(raw, raw.length - HOLD_BACK) : 0;
      if (end > 0) emit(sanitizeOutput(raw.slice(0, end), { allowedUrls }));
    }
    // An interrupted answer is incomplete: never record or cache it.
    request.signal?.throwIfAborted();
    const reply = sanitizeOutput(raw, { allowedUrls });
    emit(reply);
    return reply;
  }

  /** Decide the answer. Returns { reply, status, sources?, reason?, cached?, llm? }. */
  async function answer(question, input, { onToken, signal, requestId }) {
    const refuse = (reason) => ({ reply: refusalText(config), status: 'blocked', reason });
    const unanswered = (extra) => ({ reply: config.bot.fallback, status: 'unanswered', ...extra });

    const scan = detectInjection(question, { threshold: sec.injectionThreshold });
    if (scan.flagged) {
      logger.warn('prompt injection detected', { requestId, score: scan.score, matches: scan.matches, mode: sec.injectionMode });
      if (sec.injectionMode === 'block') return refuse('prompt_injection');
    }

    const chat = smallTalk(question, config.bot.siteName);
    if (chat) return { reply: chat, status: 'smalltalk' };

    const history = verifyHistory(input.history, {
      secret: sec.historySecret,
      maxTurns: sec.maxHistory,
      maxChars: sec.maxMessageChars,
      sanitize: sanitizeInput,
    });

    // Only first questions are cached: later ones depend on the conversation.
    const cacheKey = history.length === 0 && !scan.flagged ? question.toLowerCase().replace(/[\s?!.]+$/, '') : null;
    const hit = cacheKey && cache.get(cacheKey);
    if (hit) return { ...hit, cached: true, llm: false };

    const contexts = await retrieve(question, history, signal);
    // Nothing relevant in the content: the only allowed reply is the fallback.
    if (contexts.length === 0) return unanswered();

    const mask = sec.redactForLlm ? redactPII : (text) => text;
    const { system, messages, canary } = buildPrompt({
      config,
      question: mask(question),
      history: history.map((h) => ({ ...h, content: mask(h.content) })),
      contexts,
    });

    const paid = provider.name !== 'mock';
    const withinBudget = !paid || !budget || budget.take();
    if (!withinBudget) logger.warn('daily LLM limit reached, answering offline', { requestId, limit: budget.limit });

    const llm = paid && withinBudget;
    const reply = await generate(
      withinBudget ? provider : offline,
      { system, messages, signal, question, contexts },
      { canary, allowedUrls: collectAllowedUrls(contexts), onToken }
    );
    if (reply === LEAKED) {
      logger.warn('output blocked: system prompt leak', { requestId });
      return { ...refuse('output_leak'), llm };
    }
    if (!reply || reply.includes(config.bot.fallback)) return unanswered({ llm, reply: reply || config.bot.fallback });

    const result = { reply, status: 'answered', sources: sourcesOf(contexts), llm };
    if (cacheKey && withinBudget) cache.set(cacheKey, result);
    return result;
  }

  /**
   * @param {{message: string, history?: Array}} input
   * @param {{onToken?: (t:string)=>void, signal?: AbortSignal, requestId?: string, conversation?: string, page?: string, record?: boolean}} opts
   */
  async function chat(input, { onToken, signal, requestId, conversation, page, record: keep = true } = {}) {
    const started = Date.now();
    const messageId = crypto.randomUUID();
    const question = sanitizeInput(input?.message, { maxChars: sec.maxMessageChars });
    const record = (result) => {
      if (!keep) return;
      try {
        store?.recordMessage({
          id: messageId,
          bot: id,
          conversation,
          page,
          question,
          answer: result.reply,
          latencyMs: Date.now() - started,
          ...result,
        });
      } catch (err) {
        // Statistics must never cost a visitor their answer.
        logger.error('could not save chat record', { requestId, error: err.message });
      }
    };

    const timeout = AbortSignal.timeout(config.llm.timeoutMs);
    let result;
    try {
      result = await answer(question, input, { onToken, signal: signal ? AbortSignal.any([signal, timeout]) : timeout, requestId });
    } catch (err) {
      if (!signal?.aborted) record({ status: 'error', reason: err.name });
      throw err;
    }
    record(result);
    if (config.logging.logMessages) logger.info('chat', { requestId, question: redactPII(question), reply: redactPII(result.reply) });

    const blocked = result.status === 'blocked';
    return {
      id: messageId,
      reply: result.reply,
      sig: sign(result.reply, sec.historySecret),
      sources: result.sources || [],
      answered: !blocked && result.status !== 'unanswered',
      blocked,
      ...(blocked ? { reason: result.reason } : {}),
    };
  }

  return { chat, retrieve, clearCache: cache.clear };
}

module.exports = { createChatService, refusalText };
