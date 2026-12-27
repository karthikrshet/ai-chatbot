'use strict';

const path = require('node:path');
const { loadConfig } = require('../src/config');
const { createApp } = require('../src/app');
const { createLogger } = require('../src/logger');

const FIXTURES = path.join(__dirname, 'fixtures', 'content');

function testConfig(overrides = {}) {
  const config = loadConfig({
    env: { LLM_PROVIDER: 'mock', HISTORY_SECRET: 'test-secret', NODE_ENV: 'test' },
    config: {
      content: { dir: FIXTURES },
      llm: { mockDelayMs: 0 },
      logging: { level: 'silent' },
      storage: { file: ':memory:', mode: 'full' },
      ...overrides,
    },
  });
  return config;
}

/** Start an app on a random port and return { url, close }. */
async function startServer(overrides = {}, extra = {}) {
  const config = testConfig(overrides);
  const app = await createApp({ config, logger: createLogger('silent'), ...extra });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const { port } = server.address();
  return {
    url: `http://127.0.0.1:${port}`,
    config,
    close: () => new Promise((r) => server.close(r)),
  };
}

function postJSON(url, body, headers = {}) {
  return fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

module.exports = { testConfig, startServer, postJSON, FIXTURES };
