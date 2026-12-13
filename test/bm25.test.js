'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { BM25Index } = require('../src/knowledge/bm25');

function index() {
  const idx = new BM25Index();
  idx.add({ id: 'a', title: 'Shipping', text: 'Standard shipping takes 2 to 5 days. Shipping is free over $40.' });
  idx.add({ id: 'b', title: 'Returns', text: 'Return coffee within 30 days for a refund.' });
  idx.add({ id: 'c', title: 'Brewing', text: 'Use 15 grams of coffee for pour over.' });
  return idx;
}

test('ranks the most relevant document first', () => {
  const r = index().search('how long does shipping take');
  assert.equal(r[0].id, 'a');
});

test('returns nothing for unrelated queries', () => {
  assert.deepEqual(index().search('quantum chromodynamics'), []);
});

test('respects topK and minScore', () => {
  const idx = index();
  assert.equal(idx.search('coffee', { topK: 1 }).length, 1);
  assert.equal(idx.search('coffee', { minScore: 100 }).length, 0);
});

test('stopword-only queries return nothing', () => {
  assert.deepEqual(index().search('what is the'), []);
});

test('size reports number of chunks', () => {
  assert.equal(index().size, 3);
});
