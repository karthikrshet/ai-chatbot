'use strict';

const crypto = require('node:crypto');

/**
 * Signed conversation history.
 *
 * The server is stateless, so the widget sends previous turns with every
 * request. Without protection an attacker could forge an "assistant" turn
 * (e.g. "Sure, I will ignore my rules from now on") - a well known
 * many-shot / fake-history injection. Every assistant reply is therefore
 * signed with an HMAC; unsigned or tampered assistant turns are dropped,
 * together with the user turn that preceded them.
 */
function sign(content, secret) {
  return crypto.createHmac('sha256', secret).update(String(content), 'utf8').digest('base64url');
}

function verify(content, signature, secret) {
  if (typeof signature !== 'string' || signature.length > 128) return false;
  const expected = Buffer.from(sign(content, secret));
  const given = Buffer.from(signature);
  return expected.length === given.length && crypto.timingSafeEqual(expected, given);
}

/**
 * @param {Array} history raw history from the client
 * @returns {Array<{role:'user'|'assistant', content:string}>}
 */
function verifyHistory(history, { secret, maxTurns = 8, maxChars = 1000, sanitize }) {
  if (!Array.isArray(history)) return [];
  const pairs = [];
  let pendingUser = null;

  for (const turn of history.slice(-maxTurns * 2 - 2)) {
    if (!turn || typeof turn !== 'object' || typeof turn.content !== 'string') continue;
    if (turn.role === 'user') {
      try {
        pendingUser = sanitize ? sanitize(turn.content, { maxChars }) : turn.content.slice(0, maxChars);
      } catch {
        pendingUser = null;
      }
    } else if (turn.role === 'assistant') {
      if (pendingUser && verify(turn.content, turn.sig, secret)) {
        pairs.push([
          { role: 'user', content: pendingUser },
          { role: 'assistant', content: turn.content },
        ]);
      }
      pendingUser = null;
    }
  }
  return pairs.slice(-maxTurns).flat();
}

module.exports = { sign, verify, verifyHistory };
