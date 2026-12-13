'use strict';

const { createOpenAIProvider } = require('./openai');
const { createAnthropicProvider } = require('./anthropic');
const { createMockProvider } = require('./mock');

/** Pick the provider from config. */
function createProvider(config) {
  const { llm, bot } = config;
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

module.exports = { createProvider };
