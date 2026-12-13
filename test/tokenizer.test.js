'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { tokenize, stem } = require('../src/knowledge/tokenizer');

test('tokenize lowercases, removes stopwords and punctuation', () => {
  assert.deepEqual(tokenize('What is the Shipping cost?'), ['shipp', 'cost']);
});

test('tokenize keeps numbers and unicode letters', () => {
  const t = tokenize('Café 2025 naïve');
  assert.ok(t.includes('café'));
  assert.ok(t.includes('2025'));
});

test('tokenize handles empty input', () => {
  assert.deepEqual(tokenize(''), []);
  assert.deepEqual(tokenize(null), []);
});

test('stem strips common suffixes but keeps short words', () => {
  assert.equal(stem('returns'), 'return');
  assert.equal(stem('policies'), 'policy');
  assert.equal(stem('class'), 'class');
  assert.equal(stem('bus'), 'bus');
});

test('singular and plural forms match', () => {
  assert.deepEqual(tokenize('refund'), tokenize('refunds'));
});
