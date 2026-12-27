'use strict';

const crypto = require('node:crypto');

/**
 * Send an event to the owner's webhook.
 *
 * `text` is what Slack, Mattermost and Google Chat display, `content` is what
 * Discord displays; Zapier, Make, n8n and custom servers can use the
 * structured `data`. With HANDOFF_WEBHOOK_SECRET set, the body is signed:
 *   X-Chatbot-Signature: sha256=<hex HMAC of "<timestamp>.<body>">
 */
function createWebhook({ url, secret, timeoutMs = 8000, retries = 2, baseDelayMs = 1000 }, logger) {
  if (!url) return null;
  return async function deliver(event, data, text) {
    const body = JSON.stringify({
      event,
      text,
      content: text.slice(0, 1900),
      // Visitor text must not be able to ping a whole Discord server.
      allowed_mentions: { parse: [] },
      data,
    });
    const timestamp = String(Math.floor(Date.now() / 1000));
    const headers = { 'content-type': 'application/json', 'x-chatbot-event': event, 'x-chatbot-timestamp': timestamp };
    if (secret) headers['x-chatbot-signature'] = `sha256=${crypto.createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex')}`;

    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        const res = await fetch(url, { method: 'POST', headers, body, signal: AbortSignal.timeout(timeoutMs) });
        await res.body?.cancel();
        if (res.ok) return true;
        if (res.status < 500 && res.status !== 429) {
          logger.error('webhook rejected', { event, status: res.status });
          return false;
        }
      } catch (err) {
        logger.warn('webhook attempt failed', { event, attempt: attempt + 1, error: err.message });
      }
      if (attempt < retries) await new Promise((r) => setTimeout(r, baseDelayMs * 2 ** attempt));
    }
    logger.error('webhook gave up', { event });
    return false;
  };
}

module.exports = { createWebhook };
