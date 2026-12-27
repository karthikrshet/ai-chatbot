'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createResilientProvider } = require('../src/llm/resilient');
const { modelOptions } = require('../src/llm/openai');
const { ProviderError } = require('../src/llm/errors');

function provider(name, outcomes) {
  let calls = 0;
  return {
    name,
    get calls() {
      return calls;
    },
    async *stream() {
      const outcome = outcomes[Math.min(calls++, outcomes.length - 1)];
      for (const step of [].concat(outcome)) {
        if (step instanceof Error) throw step;
        yield step;
      }
    },
  };
}

async function read(p, request = {}) {
  let out = '';
  for await (const t of p.stream(request)) out += t;
  return out;
}

const down = new ProviderError('x', 503);

test('retries a temporary failure', async () => {
  const p = provider('a', [down, 'ok']);
  assert.equal(await read(createResilientProvider([p], { baseDelayMs: 1 })), 'ok');
  assert.equal(p.calls, 2);
});

test('switches to the fallback when the first provider stays down', async () => {
  const a = provider('a', [down]);
  const b = provider('b', ['from b']);
  assert.equal(await read(createResilientProvider([a, b], { baseDelayMs: 1 })), 'from b');
  assert.equal(a.calls, 2);
});

test('does not retry a rejected key, but still fails over', async () => {
  const a = provider('a', [new ProviderError('a', 401)]);
  const b = provider('b', ['ok']);
  assert.equal(await read(createResilientProvider([a, b], { baseDelayMs: 1 })), 'ok');
  assert.equal(a.calls, 1);
});

test('never restarts an answer that already began', async () => {
  const a = provider('a', [['half ', down], 'full']);
  await assert.rejects(() => read(createResilientProvider([a], { baseDelayMs: 1 })), /503/);
  assert.equal(a.calls, 1);
});

test('stops when the visitor disconnects during backoff', async () => {
  const controller = new AbortController();
  const p = createResilientProvider([provider('a', [down])], { baseDelayMs: 5000 });
  setTimeout(() => controller.abort(), 10);
  await assert.rejects(() => read(p, { signal: controller.signal }), { name: 'AbortError' });
});

const openai = (model, extra) => modelOptions({ baseUrl: 'https://api.openai.com/v1', model, maxTokens: 600, ...extra });

test('sends each OpenAI model only the options it accepts', () => {
  assert.deepEqual(openai('gpt-6-luna'), { max_completion_tokens: 600, reasoning_effort: 'none', temperature: 0.2 });
  assert.deepEqual(openai('gpt-6-luna', { reasoningEffort: 'low' }), { max_completion_tokens: 600, reasoning_effort: 'low' });
  assert.deepEqual(openai('gpt-6-astra'), { max_completion_tokens: 600 });
  assert.deepEqual(openai('gpt-6.1-sol'), { max_completion_tokens: 600 });
});

test('keeps the classic options for other OpenAI-compatible servers', () => {
  const options = modelOptions({ baseUrl: 'http://localhost:11434/v1', model: 'llama3.2', maxTokens: 300, temperature: 0.1 });
  assert.deepEqual(options, { max_tokens: 300, temperature: 0.1 });
});
