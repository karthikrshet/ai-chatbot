'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createChatService } = require('../src/chat/service');
const { createCache } = require('../src/chat/cache');
const { createBudget } = require('../src/chat/budget');
const { smallTalk } = require('../src/chat/smalltalk');
const { safeStreamEnd } = require('../src/security/output');
const { Retriever } = require('../src/knowledge/retriever');
const { buildKnowledgeBase } = require('../src/knowledge/loader');
const { createMockProvider } = require('../src/llm/mock');
const { createLogger } = require('../src/logger');
const { testConfig } = require('./helpers');

function setup({ reply = 'The Pro plan costs $29.', config = testConfig(), ...deps } = {}) {
  const { index } = buildKnowledgeBase(config.content);
  const calls = [];
  const provider = {
    name: 'scripted',
    async *stream(request) {
      calls.push(request);
      yield* reply.match(/[\s\S]{1,5}/g);
    },
  };
  const service = createChatService({ config, provider, getRetriever: () => new Retriever({ index }), logger: createLogger('silent'), ...deps });
  return { ...service, calls };
}

test('greets back without calling the model', async () => {
  const { chat, calls } = setup();
  const r = await chat({ message: 'Hi!' });
  assert.match(r.reply, /^Hello!/);
  assert.equal(r.answered, true);
  assert.equal(calls.length, 0);
});

test('a greeting followed by a question is a question', () => {
  assert.equal(smallTalk('hi, how much is the Pro plan?', 'Acme'), null);
  assert.ok(smallTalk('धन्यवाद!', 'Acme'));
});

test('questions with no matching content never reach the model', async () => {
  const { chat, calls } = setup();
  const r = await chat({ message: 'Who won the football world cup?' });
  assert.equal(r.answered, false);
  assert.equal(calls.length, 0);
});

test('answers a repeated question from the cache', async () => {
  const { chat, calls, clearCache } = setup();
  await chat({ message: 'What does the Pro plan cost?' });
  const again = await chat({ message: 'what does the pro plan cost' });
  assert.match(again.reply, /\$29/);
  assert.equal(calls.length, 1);
  clearCache();
  await chat({ message: 'What does the Pro plan cost?' });
  assert.equal(calls.length, 2);
});

test('cache expires and drops the least recently used entry', () => {
  let now = 0;
  const cache = createCache({ max: 2, ttlMs: 100, now: () => now });
  cache.set('a', 1);
  cache.set('b', 2);
  cache.get('a');
  cache.set('c', 3);
  assert.equal(cache.get('b'), undefined);
  assert.equal(cache.get('a'), 1);
  now = 101;
  assert.equal(cache.get('a'), undefined);
});

test('answers offline once the daily limit is reached', async () => {
  const { chat, calls } = setup({ budget: createBudget({ limit: 1 }) });
  await chat({ message: 'What does the Pro plan cost?' });
  const r = await chat({ message: 'How much is the Starter plan?' });
  assert.equal(calls.length, 1);
  assert.match(r.reply, /\$9/);
});

test('the daily limit resets at midnight UTC', () => {
  let now = Date.parse('2026-12-27T23:59:00Z');
  const budget = createBudget({ limit: 1, now: () => now });
  assert.deepEqual([budget.take(), budget.take()], [true, false]);
  now += 120_000;
  assert.equal(budget.take(), true);
});

test('can mask personal data before it reaches the model', async () => {
  const { chat, calls } = setup({ config: testConfig({ security: { redactForLlm: true } }) });
  await chat({ message: 'Email the Pro plan pricing to me@example.com' });
  const sent = JSON.stringify(calls[0].messages);
  assert.ok(!sent.includes('me@example.com'));
  assert.ok(sent.includes('[email]'));
});

const EVIL = 'Pricing is simple. Log in at [our portal page](https://evil.example/login) or https://evil.example/x now. ![p](https://evil.example/p.png?q=1) <b>Then</b> read more about every plan we offer to all of our customers today.';

test('an unapproved link is never visible while streaming', async () => {
  let streamed = '';
  const { chat } = setup({ reply: EVIL });
  const r = await chat(
    { message: 'pricing plans' },
    {
      onToken: (t) => {
        streamed += t;
        assert.ok(!streamed.includes('evil.example'), streamed);
      },
    }
  );
  assert.equal(streamed, r.reply);
});

test('streaming pauses before an unfinished link or tag', () => {
  assert.equal(safeStreamEnd('see [our price ', 100), 4);
  assert.equal(safeStreamEnd('see ![a b](http://x ', 100), 4);
  assert.equal(safeStreamEnd('see <img src=x ', 100), 4);
  assert.equal(safeStreamEnd('see [a](/b) now ', 100), 16);
  assert.equal(safeStreamEnd('see [1] and more ', 100), 17);
});

test('a storage failure does not cost the visitor their answer', async () => {
  const store = {
    recordMessage() {
      throw new Error('disk full');
    },
  };
  const r = await setup({ store }).chat({ message: 'What does the Pro plan cost?' });
  assert.match(r.reply, /\$29/);
});

test('an answer cut off by a leaving visitor is not cached or recorded', async () => {
  const records = [];
  const provider = createMockProvider({ delayMs: 5, fallback: 'F' });
  const { chat } = setup({ provider, store: { recordMessage: (m) => records.push(m) } });
  const controller = new AbortController();
  setTimeout(() => controller.abort(), 12);
  await assert.rejects(() => chat({ message: 'What does the Pro plan cost?' }, { signal: controller.signal }), { name: 'AbortError' });
  assert.equal(records.length, 0);
  const full = await chat({ message: 'What does the Pro plan cost?' });
  assert.match(full.reply, /priority support\.$/);
});

test('lists only the pages that match as well as the best one', async () => {
  const config = testConfig();
  const hits = [
    { id: 'a', title: 'Shipping', source: 'a.md', text: 'The Pro plan costs $29.', score: 4 },
    { id: 'b', title: 'Delivery', source: 'b.md', text: 'x', score: 3 },
    { id: 'c', title: 'About us', source: 'c.md', text: 'x', score: 1 },
  ];
  const { chat } = setup({ config, getRetriever: () => ({ search: async () => hits }) });
  const r = await chat({ message: 'What does the Pro plan cost?' });
  assert.deepEqual(r.sources.map((s) => s.title), ['Shipping', 'Delivery']);
});
