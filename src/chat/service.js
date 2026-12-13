'use strict';

const { sanitizeInput } = require('../security/sanitize');
const { detectInjection } = require('../security/injection');
const { buildPrompt } = require('../security/prompt');
const { sanitizeOutput, checkLeak, collectAllowedUrls } = require('../security/output');
const { sign, verifyHistory } = require('../security/history');

const HOLD_BACK = 48; // chars kept back while streaming so a leak can be caught before it is shown

function refusalText(config) {
  return `I can only help with questions about ${config.bot.siteName}. What would you like to know?`;
}

/**
 * The chat pipeline:
 *   sanitize -> injection check -> verify history -> retrieve -> hardened
 *   prompt -> stream from LLM (leak watch) -> output guard -> sign reply
 */
function createChatService({ config, provider, getIndex, logger }) {
  const sec = config.security;

  function retrieve(question, history) {
    const index = getIndex();
    let results = index.search(question, { topK: config.content.topK, minScore: config.content.minScore });
    // Follow-up questions ("how much does it cost?") often need the topic of
    // the previous question to retrieve the right content.
    if (results.length < 2) {
      const prevUser = [...history].reverse().find((h) => h.role === 'user');
      if (prevUser) {
        const extra = index.search(`${prevUser.content} ${question}`, {
          topK: config.content.topK,
          minScore: config.content.minScore,
        });
        const seen = new Set(results.map((r) => r.id));
        results = results.concat(extra.filter((r) => !seen.has(r.id))).slice(0, config.content.topK);
      }
    }
    return results;
  }

  function sourcesOf(contexts) {
    const seen = new Set();
    const out = [];
    for (const c of contexts) {
      const key = c.url || c.source;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ title: c.title, heading: c.heading || null, url: c.url || null });
    }
    return out.slice(0, 3);
  }

  function finish(reply, extra = {}) {
    return { reply, sig: sign(reply, sec.historySecret), sources: [], blocked: false, ...extra };
  }

  /**
   * @param {{message: string, history?: Array}} input
   * @param {{onToken?: (t:string)=>void, signal?: AbortSignal, requestId?: string}} opts
   */
  async function chat(input, { onToken, signal, requestId } = {}) {
    const question = sanitizeInput(input?.message, { maxChars: sec.maxMessageChars });

    const scan = detectInjection(question, { threshold: sec.injectionThreshold });
    if (scan.flagged) {
      logger.warn('prompt injection detected', { requestId, score: scan.score, matches: scan.matches, mode: sec.injectionMode });
      if (sec.injectionMode === 'block') {
        return finish(refusalText(config), { blocked: true, reason: 'prompt_injection' });
      }
    }

    const history = verifyHistory(input?.history, {
      secret: sec.historySecret,
      maxTurns: sec.maxHistory,
      maxChars: sec.maxMessageChars,
      sanitize: sanitizeInput,
    });

    const contexts = retrieve(question, history);
    const { system, messages, canary } = buildPrompt({ config, question, history, contexts });

    const timeout = AbortSignal.timeout(config.llm.timeoutMs);
    const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;

    let raw = '';
    let emitted = 0;
    for await (const delta of provider.stream({ system, messages, signal: combined, question, contexts })) {
      raw += delta;
      if (!checkLeak(raw, { canary }).ok) {
        logger.warn('output blocked: system prompt leak', { requestId });
        return finish(refusalText(config), { blocked: true, reason: 'output_leak' });
      }
      if (onToken) {
        // Emit up to the last whitespace before the hold-back window so the
        // widget's typing effect never shows half words.
        const end = raw.lastIndexOf(' ', raw.length - HOLD_BACK);
        if (end > emitted) {
          onToken(raw.slice(emitted, end + 1));
          emitted = end + 1;
        }
      }
    }

    const leak = checkLeak(raw, { canary });
    if (!leak.ok) {
      logger.warn('output blocked: system prompt leak', { requestId, reason: leak.reason });
      return finish(refusalText(config), { blocked: true, reason: 'output_leak' });
    }

    const reply = sanitizeOutput(raw, { allowedUrls: collectAllowedUrls(contexts) }) || config.bot.fallback;
    if (onToken && raw.length > emitted) onToken(raw.slice(emitted));

    if (config.logging.logMessages) logger.info('chat', { requestId, question, reply });
    return finish(reply, { sources: reply === config.bot.fallback ? [] : sourcesOf(contexts) });
  }

  return { chat, retrieve };
}

module.exports = { createChatService, refusalText };
