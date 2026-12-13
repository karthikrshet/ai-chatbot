'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { chunkText } = require('../src/knowledge/chunker');

test('keeps headings with their content', () => {
  const chunks = chunkText('# Shipping\n\nWe ship fast.\n\n## Returns\n\nReturn within 30 days.', { chunkSize: 500 });
  assert.equal(chunks.length, 2);
  assert.equal(chunks[0].heading, 'Shipping');
  assert.equal(chunks[1].heading, 'Returns');
  assert.match(chunks[1].text, /30 days/);
});

test('splits long text into chunks no larger than ~chunkSize', () => {
  const para = 'This is a sentence about coffee. '.repeat(100);
  const chunks = chunkText(para, { chunkSize: 300, chunkOverlap: 50 });
  assert.ok(chunks.length > 5);
  for (const c of chunks) assert.ok(c.text.length <= 400, `chunk too long: ${c.text.length}`);
});

test('ignores empty input', () => {
  assert.deepEqual(chunkText('', {}), []);
});

test('fixes overlap >= size', () => {
  const chunks = chunkText('a b c d e f g h. '.repeat(50), { chunkSize: 100, chunkOverlap: 200 });
  assert.ok(chunks.length > 1);
});
