'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { createOpenAIProvider } = require('../src/llm/openai');
const { createAnthropicProvider } = require('../src/llm/anthropic');
const { ProviderError } = require('../src/llm/errors');

function fakeUpstream(handler) {
  return new Promise((resolve) => {
    const server = http.createServer(handler);
    server.listen(0, '127.0.0.1', () => resolve({ server, url: `http://127.0.0.1:${server.address().port}` }));
  });
}

function readBody(req) {
  return new Promise((r) => {
    let b = '';
    req.on('data', (c) => (b += c));
    req.on('end', () => r(JSON.parse(b)));
  });
}

test('openai provider streams deltas and sends system message first', async () => {
  let received;
  const { server, url } = await fakeUpstream(async (req, res) => {
    received = { headers: req.headers, body: await readBody(req) };
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.write('data: {"choices":[{"delta":{"content":"Hel"}}]}\n\n');
    res.write('data: {"choices":[{"delta":{"content":"lo"}}]}\n\n');
    res.end('data: [DONE]\n\n');
  });
  const p = createOpenAIProvider({ baseUrl: url, apiKey: 'k', model: 'm', maxTokens: 10, temperature: 0 });
  let out = '';
  for await (const t of p.stream({ system: 'SYS', messages: [{ role: 'user', content: 'hi' }] })) out += t;
  server.close();
  assert.equal(out, 'Hello');
  assert.equal(received.headers.authorization, 'Bearer k');
  assert.equal(received.body.messages[0].role, 'system');
  assert.equal(received.body.stream, true);
});

test('anthropic provider streams text deltas', async () => {
  let received;
  const { server, url } = await fakeUpstream(async (req, res) => {
    received = { headers: req.headers, body: await readBody(req) };
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.write('event: content_block_delta\ndata: {"delta":{"type":"text_delta","text":"Hi "}}\n\n');
    res.write('event: content_block_delta\ndata: {"delta":{"type":"text_delta","text":"there"}}\n\n');
    res.end('event: message_stop\ndata: {}\n\n');
  });
  const p = createAnthropicProvider({ baseUrl: url, apiKey: 'k', model: 'm', maxTokens: 10, temperature: 0 });
  let out = '';
  for await (const t of p.stream({ system: 'SYS', messages: [{ role: 'user', content: 'hi' }] })) out += t;
  server.close();
  assert.equal(out, 'Hi there');
  assert.equal(received.headers['x-api-key'], 'k');
  assert.equal(received.body.system, 'SYS');
});

test('upstream errors become ProviderError without leaking body in message', async () => {
  const { server, url } = await fakeUpstream((req, res) => {
    res.writeHead(401);
    res.end('{"error":"invalid key sk-123"}');
  });
  const p = createOpenAIProvider({ baseUrl: url, apiKey: 'bad', model: 'm' });
  await assert.rejects(
    async () => {
      for await (const _ of p.stream({ system: '', messages: [] })) void _;
    },
    (err) => err instanceof ProviderError && err.status === 401 && !err.message.includes('sk-123')
  );
  server.close();
});

test('openai provider retries without optional settings a model rejects', async () => {
  const bodies = [];
  const { server, url } = await fakeUpstream(async (req, res) => {
    bodies.push(await readBody(req));
    if (bodies.length === 1) return res.writeHead(400).end('{"error":{"message":"Unsupported parameter: temperature"}}');
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    return res.end('data: {"choices":[{"delta":{"content":"ok"}}]}\n\ndata: [DONE]\n\n');
  });
  const p = createOpenAIProvider({ baseUrl: url, model: 'm', maxTokens: 10, temperature: 0 });
  let out = '';
  for await (const t of p.stream({ system: '', messages: [] })) out += t;
  server.close();
  assert.equal(out, 'ok');
  assert.equal('temperature' in bodies[0], true);
  assert.equal('temperature' in bodies[1], false);
});
