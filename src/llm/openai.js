'use strict';

const { parseSSE } = require('./sse');
const { ProviderError } = require('./errors');

// Models that reason before answering. They reject `temperature` unless
// reasoning is off, and count hidden reasoning against the token limit.
const REASONING_MODEL = /^(gpt-(?:[5-9]|\d{2,})|o\d)/i;
// Reasoning models that can switch it off, which suits short grounded answers.
const CAN_SKIP_REASONING = /^gpt-6(?:\.\d+)?-(?:luna|sol|terra)$/i;
const NO_SKIP = /^gpt-6\.1-sol$/i;

/** Request options that differ between model generations. */
function modelOptions(llm) {
  const isOpenAI = /^https:\/\/api\.openai\.com\b/i.test(llm.baseUrl);
  const reasoning = isOpenAI && REASONING_MODEL.test(llm.model);
  const effort = llm.reasoningEffort || (isOpenAI && CAN_SKIP_REASONING.test(llm.model) && !NO_SKIP.test(llm.model) ? 'none' : '');
  return {
    [isOpenAI ? 'max_completion_tokens' : 'max_tokens']: llm.maxTokens,
    ...(effort ? { reasoning_effort: effort } : {}),
    ...(!reasoning || effort === 'none' ? { temperature: llm.temperature ?? 0.2 } : {}),
  };
}

/** Only what every OpenAI-compatible server accepts. */
function minimalOptions(options) {
  const { temperature, reasoning_effort, ...rest } = options;
  return rest;
}

/**
 * OpenAI-compatible chat completions provider. Works with OpenAI, Azure
 * OpenAI (via base URL), Groq, Together, OpenRouter, LM Studio, vLLM and
 * Ollama's /v1 endpoint.
 */
function createOpenAIProvider(llm) {
  const url = llm.baseUrl.replace(/\/$/, '') + '/chat/completions';

  function send(options, { system, messages, signal }) {
    return fetch(url, {
      method: 'POST',
      signal,
      headers: {
        'content-type': 'application/json',
        ...(llm.apiKey ? { authorization: `Bearer ${llm.apiKey}` } : {}),
      },
      body: JSON.stringify({
        model: llm.model,
        stream: true,
        ...options,
        messages: [{ role: 'system', content: system }, ...messages],
      }),
    });
  }

  return {
    name: 'openai',
    async *stream(request) {
      const options = modelOptions(llm);
      let res = await send(options, request);
      if (res.status === 400) {
        // A model that dislikes one of the optional settings: try without them.
        const error = await ProviderError.fromResponse('openai', res);
        if (!/temperature|reasoning_effort|unsupported/i.test(error.detail)) throw error;
        res = await send(minimalOptions(options), request);
      }
      if (!res.ok) throw await ProviderError.fromResponse('openai', res);

      for await (const evt of parseSSE(res.body)) {
        if (evt.data === '[DONE]') return;
        let json;
        try {
          json = JSON.parse(evt.data);
        } catch {
          continue;
        }
        if (json.error) throw new ProviderError('openai', 502, String(evt.data).slice(0, 500));
        const delta = json.choices?.[0]?.delta?.content;
        if (delta) yield delta;
      }
    },
  };
}

module.exports = { createOpenAIProvider, modelOptions };
