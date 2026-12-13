'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockProvider } = require('../src/llm/mock');

const p = createMockProvider({ delayMs: 0, fallback: 'FALLBACK' });

test('answers from the best matching sentences', () => {
  const ctx = [{ text: 'The Pro plan costs $29 per month. The sky is blue.' }];
  assert.equal(p.answer('how much is the pro plan', ctx), 'The Pro plan costs $29 per month.');
});

test('falls back when nothing matches', () => {
  assert.equal(p.answer('weather', []), 'FALLBACK');
  assert.equal(p.answer('weather', [{ text: 'Coffee is roasted on Mondays.' }]), 'FALLBACK');
});

test('streams the answer in pieces', async () => {
  let out = '';
  for await (const t of p.stream({ question: 'pro plan cost', contexts: [{ text: 'The Pro plan costs $29 per month.' }] })) out += t;
  assert.equal(out, 'The Pro plan costs $29 per month.');
});
