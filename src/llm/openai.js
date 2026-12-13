'use strict';

const { parseSSE } = require('./sse');
const { ProviderError } = require('./errors');

/**
 * OpenAI-compatible chat completions provider. Works with OpenAI, Azure
 * OpenAI (via base URL), Groq, Together, OpenRouter, LM Studio, vLLM and
 * Ollama's /v1 endpoint.
 */
function createOpenAIProvider(llm) {
  const url = llm.baseUrl.replace(/\/$/, '') + '/chat/completions';

  return {
    name: 'openai',
    async *stream({ system, messages, signal }) {
      const res = await fetch(url, {
        method: 'POST',
        signal,
        headers: {
          'content-type': 'application/json',
          ...(llm.apiKey ? { authorization: `Bearer ${llm.apiKey}` } : {}),
        },
        body: JSON.stringify({
          model: llm.model,
          stream: true,
          max_tokens: llm.maxTokens,
          temperature: llm.temperature,
          messages: [{ role: 'system', content: system }, ...messages],
        }),
      });
      if (!res.ok) throw await ProviderError.fromResponse('openai', res);

      for await (const evt of parseSSE(res.body)) {
        if (evt.data === '[DONE]') return;
        let json;
        try {
          json = JSON.parse(evt.data);
        } catch {
          continue;
        }
        const delta = json.choices?.[0]?.delta?.content;
        if (delta) yield delta;
      }
    },
  };
}

module.exports = { createOpenAIProvider };
