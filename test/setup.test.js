'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildEnv, normalizeOrigin } = require('../scripts/setup');

test('setup writes a safe configuration with separate secrets', () => {
  const env = buildEnv({ siteName: 'Acme\nADMIN_TOKEN=x', origin: 'https://acme.example', provider: 'openai', apiKey: 'k', crawl: true, analytics: false });
  assert.equal(env.match(/^ADMIN_TOKEN=/gm).length, 1);
  assert.match(env, /^CRAWL_URL=https:\/\/acme\.example$/m);
  const secrets = [...env.matchAll(/=([0-9a-f]{64})$/gm)].map((m) => m[1]);
  assert.equal(new Set(secrets).size, 2);
});

test('setup accepts a website address in any common form', () => {
  assert.equal(normalizeOrigin('www.acme.example/shop'), 'https://www.acme.example');
  assert.equal(normalizeOrigin('http://localhost:3000'), 'http://localhost:3000');
  assert.equal(normalizeOrigin(''), '');
  assert.equal(normalizeOrigin('not a site'), null);
});
