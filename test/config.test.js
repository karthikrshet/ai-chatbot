'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadConfig, validateConfig } = require('../src/config');

test('defaults to the mock provider', () => {
  const c = loadConfig({ env: { LLM_PROVIDER: '' } });
  assert.equal(c.llm.provider, 'mock');
});

test('provider defaults for ollama', () => {
  const c = loadConfig({ env: { LLM_PROVIDER: 'ollama', LLM_MODEL: '', LLM_BASE_URL: '' } });
  assert.equal(c.llm.baseUrl, 'http://localhost:11434/v1');
  assert.equal(c.llm.model, 'llama3.2');
});

test('parses allowed origins list', () => {
  const c = loadConfig({ env: { ALLOWED_ORIGINS: 'https://a.example, https://b.example' } });
  assert.deepEqual(c.security.allowedOrigins, ['https://a.example', 'https://b.example']);
});

test('validation catches missing keys and bad values', () => {
  const c = loadConfig({ env: { LLM_PROVIDER: 'openai', LLM_API_KEY: '', OPENAI_API_KEY: '', ANTHROPIC_API_KEY: '', INJECTION_MODE: 'nope' } });
  const errors = validateConfig(c);
  assert.ok(errors.some((e) => e.includes('LLM_API_KEY')));
  assert.ok(errors.some((e) => e.includes('INJECTION_MODE')));
});

test('production requires origins and history secret', () => {
  const c = loadConfig({ env: { NODE_ENV: 'production', ALLOWED_ORIGINS: '', HISTORY_SECRET: '', LLM_PROVIDER: 'mock' } });
  const errors = validateConfig(c);
  assert.ok(errors.some((e) => e.includes('ALLOWED_ORIGINS')));
  assert.ok(errors.some((e) => e.includes('HISTORY_SECRET')));
});

test('every setting that is read is declared, and documented settings exist', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const { SETTINGS } = require('../src/config');
  const root = path.join(__dirname, '..');
  const used = new Set([...fs.readFileSync(path.join(root, 'src/config.js'), 'utf8').matchAll(/\benv\.([A-Z][A-Z0-9_]+)/g)].map((m) => m[1]));
  assert.deepEqual([...used].filter((name) => !SETTINGS.includes(name)), []);
  const documented = [...fs.readFileSync(path.join(root, '.env.example'), 'utf8').matchAll(/^#? ?([A-Z][A-Z0-9_]+)=/gm)].map((m) => m[1]);
  assert.deepEqual(documented.filter((name) => !SETTINGS.includes(name)), []);
});
