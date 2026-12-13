'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { parseSSE } = require('../src/llm/sse');

async function collect(chunks) {
  async function* body() {
    for (const c of chunks) yield new TextEncoder().encode(c);
  }
  const out = [];
  for await (const e of parseSSE(body())) out.push(e);
  return out;
}

test('parses events split across chunks', async () => {
  const events = await collect(['event: a\nda', 'ta: {"x":1}\n\n', 'data: hello\n\n']);
  assert.deepEqual(events, [
    { event: 'a', data: '{"x":1}' },
    { event: 'message', data: 'hello' },
  ]);
});

test('ignores comments and joins multi-line data', async () => {
  const events = await collect([': ping\n\n', 'data: a\ndata: b\n\n']);
  assert.deepEqual(events, [{ event: 'message', data: 'a\nb' }]);
});

test('handles CRLF line endings', async () => {
  const events = await collect(['data: x\r\n\r\n']);
  assert.deepEqual(events, [{ event: 'message', data: 'x' }]);
});
