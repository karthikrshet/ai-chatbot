#!/usr/bin/env node
'use strict';

/**
 * Create .env with strong secrets by answering a few questions.
 *
 *   npm run setup
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const readline = require('node:readline/promises');

const TARGET = path.join(process.cwd(), '.env');
const KEYED = new Set(['openai', 'anthropic']);

/** One .env line. Line breaks would let a value add settings of its own. */
const line = (key, value) => `${key}=${String(value).replace(/[\r\n]+/g, ' ').trim()}`;

function buildEnv({ siteName, origin, provider, apiKey, crawl, analytics }, secret = () => crypto.randomBytes(32).toString('hex')) {
  return [
    '# Created by `npm run setup`. All settings: .env.example',
    line('SITE_NAME', siteName),
    line('ALLOWED_ORIGINS', origin),
    line('LLM_PROVIDER', provider),
    ...(apiKey ? [line('LLM_API_KEY', apiKey)] : []),
    ...(crawl && origin ? [line('CRAWL_URL', origin)] : []),
    line('ANALYTICS', analytics ? 'full' : 'basic'),
    line('HISTORY_SECRET', secret()),
    line('ADMIN_TOKEN', secret()),
    '',
  ].join('\n');
}

function normalizeOrigin(value) {
  if (!value.trim()) return '';
  try {
    return new URL(/^https?:\/\//i.test(value) ? value.trim() : `https://${value.trim()}`).origin;
  } catch {
    return null;
  }
}

async function main() {
  if (fs.existsSync(TARGET)) {
    console.error('.env already exists. Edit it, or delete it to start again.');
    process.exit(1);
  }
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const yes = async (question) => /^y/i.test(await rl.question(`${question} (y/N) `));

  const siteName = (await rl.question('Company or website name: ')) || 'our website';
  let origin = null;
  while (origin === null) origin = normalizeOrigin(await rl.question('Website address (e.g. www.example.com, empty for now): '));
  let provider = '';
  while (!['mock', 'openai', 'anthropic', 'ollama'].includes(provider)) {
    provider = ((await rl.question('AI provider: openai, anthropic, ollama or mock (free, offline) [mock]: ')) || 'mock').trim().toLowerCase();
  }
  const apiKey = KEYED.has(provider) ? await rl.question('API key: ') : '';
  const crawl = origin ? await yes('Read the content from your website automatically?') : false;
  const analytics = await yes('Save questions and answers so you can see what visitors ask? Emails, phone and card numbers are masked.');
  rl.close();

  const env = buildEnv({ siteName, origin, provider, apiKey, crawl, analytics });
  fs.writeFileSync(TARGET, env, { mode: 0o600, flag: 'wx' });
  console.log(`\nSaved .env. Start with: npm start\nDashboard: http://localhost:8787/admin/\nDashboard token: ${env.match(/^ADMIN_TOKEN=(.*)$/m)[1]}\n`);
}

if (require.main === module) main();

module.exports = { buildEnv, normalizeOrigin };
