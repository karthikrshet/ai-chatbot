'use strict';

const RETRYABLE = new Set([408, 409, 425, 429, 500, 502, 503, 504, 529]);

function isRetryable(err) {
  if (err?.name === 'AbortError' || err?.name === 'TimeoutError') return false;
  if (typeof err?.status === 'number') return RETRYABLE.has(err.status);
  return err instanceof TypeError; // fetch network failure
}

const wait = (ms, signal) =>
  new Promise((resolve, reject) => {
    const done = () => {
      signal?.removeEventListener('abort', stop);
      resolve();
    };
    const timer = setTimeout(done, ms);
    function stop() {
      clearTimeout(timer);
      reject(signal.reason);
    }
    if (signal?.aborted) stop();
    else signal?.addEventListener('abort', stop, { once: true });
  });

/**
 * Wrap providers with retries and failover. Each provider is tried
 * `retries + 1` times with exponential backoff, then the next one takes over.
 *
 * Nothing is retried once the first token was sent: restarting an answer the
 * visitor is already reading would show them garbled text.
 */
function createResilientProvider(providers, { retries = 1, baseDelayMs = 400, logger } = {}) {
  return {
    name: providers[0].name,
    async *stream(request) {
      let lastError;
      for (const [position, provider] of providers.entries()) {
        for (let attempt = 0; attempt <= retries; attempt++) {
          let started = false;
          try {
            for await (const delta of provider.stream(request)) {
              started = true;
              yield delta;
            }
            return;
          } catch (err) {
            if (started || request.signal?.aborted) throw err;
            lastError = err;
            logger?.warn('llm attempt failed', { provider: provider.name, attempt: attempt + 1, status: err?.status, error: err?.message });
            if (!isRetryable(err)) break;
            if (attempt < retries) await wait(baseDelayMs * 2 ** attempt, request.signal);
          }
        }
        if (position < providers.length - 1) logger?.warn('switching to fallback provider', { from: provider.name, to: providers[position + 1].name });
      }
      throw lastError;
    },
  };
}

module.exports = { createResilientProvider, isRetryable };
