'use strict';

const { createOpenAIProvider } = require('./openai');
const { createAnthropicProvider } = require('./anthropic');
const { createMockProvider } = require('./mock');
const { createResilientProvider } = require('./resilient');

function createSingleProvider(llm, bot) {
  switch (llm.provider) {
    case 'openai':
      return createOpenAIProvider(llm);
    case 'ollama':
      // Ollama exposes an OpenAI-compatible API at /v1.
      return { ...createOpenAIProvider(llm), name: 'ollama' };
    case 'anthropic':
      return createAnthropicProvider(llm);
    case 'mock':
    default:
      return createMockProvider({ fallback: bot.fallback, delayMs: llm.mockDelayMs ?? 12 });
  }
}

/** Pick the provider from config, with retries and an optional fallback. */
function createProvider(config, logger) {
  const { llm, bot } = config;
  const providers = [createSingleProvider(llm, bot)];
  if (llm.fallback?.provider) providers.push(createSingleProvider({ ...llm, ...llm.fallback }, bot));
  if (providers.length === 1 && llm.provider === 'mock') return providers[0];
  return createResilientProvider(providers, { retries: llm.retries, logger });
}

module.exports = { createProvider, createSingleProvider };
