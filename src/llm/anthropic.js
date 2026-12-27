'use strict';

const { parseSSE } = require('./sse');
const { ProviderError } = require('./errors');

/** Anthropic Messages API provider (streaming). */
function createAnthropicProvider(llm) {
  const url = llm.baseUrl.replace(/\/$/, '') + '/v1/messages';

  return {
    name: 'anthropic',
    async *stream({ system, messages, signal }) {
      const res = await fetch(url, {
        method: 'POST',
        signal,
        headers: {
          'content-type': 'application/json',
          'x-api-key': llm.apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: llm.model,
          max_tokens: llm.maxTokens,
          // Newer Claude models reject sampling settings, so only send one the owner chose.
          ...(llm.temperature === undefined ? {} : { temperature: llm.temperature }),
          stream: true,
          system,
          messages,
        }),
      });
      if (!res.ok) throw await ProviderError.fromResponse('anthropic', res);

      for await (const evt of parseSSE(res.body)) {
        if (evt.event === 'message_stop') return;
        if (evt.event === 'error') throw new ProviderError('anthropic', 502, evt.data);
        if (evt.event !== 'content_block_delta') continue;
        try {
          const json = JSON.parse(evt.data);
          if (json.delta?.type === 'text_delta' && json.delta.text) yield json.delta.text;
        } catch {
          /* ignore malformed event */
        }
      }
    },
  };
}

module.exports = { createAnthropicProvider };
