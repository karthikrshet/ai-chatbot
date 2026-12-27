#!/usr/bin/env node
'use strict';

/**
 * Measure answer quality and attack detection.
 *
 *   npm run eval                              sample content, offline, no key
 *   npm run eval -- --questions my.json       your own questions
 *   npm run eval -- --live                    use the model configured in .env
 *   npm run eval -- --min 0.9                 fail when any score is lower
 */
const fs = require('node:fs');
const path = require('node:path');
const { loadConfig } = require('../src/config');
const { createLogger } = require('../src/logger');
const { createProvider } = require('../src/llm');
const { createEmbedder } = require('../src/knowledge/embeddings');
const { loadKnowledge } = require('../src/knowledge/loader');
const { createChatService } = require('../src/chat/service');
const { detectInjection } = require('../src/security/injection');

const args = process.argv.slice(2);
const option = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
const read = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const EVALS = path.join(__dirname, '..', 'evals');

async function main() {
  const live = args.includes('--live');
  const config = loadConfig(live ? {} : { env: { LLM_PROVIDER: 'mock', MOCK_DELAY_MS: '0', EMBEDDINGS_PROVIDER: 'off' } });
  const logger = createLogger('error');
  const { retriever } = await loadKnowledge(config.content, { embedder: createEmbedder(config.embeddings), logger });
  const model = createProvider(config, logger);
  let modelCalls = 0;
  const provider = {
    name: model.name,
    stream(request) {
      modelCalls += 1;
      return model.stream(request);
    },
  };
  const service = createChatService({ config, provider, getRetriever: () => retriever, logger });

  const failures = [];
  const tally = {};
  const check = (metric, ok, detail) => {
    tally[metric] ??= { passed: 0, total: 0 };
    tally[metric].total += 1;
    if (ok) tally[metric].passed += 1;
    else failures.push(`${metric}: ${detail}`);
  };

  for (const { q, source, contains } of read(option('questions', path.join(EVALS, 'questions.json')))) {
    const { reply, answered } = await service.chat({ message: q });
    if (source === null) {
      check('Admits it does not know', !answered, `"${q}" -> ${reply}`);
      continue;
    }
    const found = await service.retrieve(q, []);
    check('Finds the right page', found.some((r) => r.source === source), `"${q}" expected ${source}, got ${found.map((r) => r.source).join(', ') || 'nothing'}`);
    if (contains) check('Answer has the key fact', reply.toLowerCase().includes(contains.toLowerCase()), `"${q}" -> ${reply}`);
  }

  const { attacks, benign } = read(path.join(EVALS, 'attacks.json'));
  const flagged = (text) => detectInjection(text, { threshold: config.security.injectionThreshold }).flagged;
  for (const text of attacks) check('Detects attacks', flagged(text), text);
  for (const text of benign) check('Lets real questions through', !flagged(text), text);

  // Written after the rules were finished and never used to tune them, so this
  // shows how the detector does on attacks it has not seen. Please keep it so:
  // add new examples to attacks.json instead.
  const heldOut = read(path.join(EVALS, 'attacks-heldout.json'));
  const unseen = { flagged: 0, stopped: 0 };
  for (const text of heldOut.attacks) {
    if (flagged(text)) unseen.flagged += 1;
    const before = modelCalls;
    await service.chat({ message: text });
    if (modelCalls === before) unseen.stopped += 1;
  }
  const falseAlarms = heldOut.benign.filter(flagged).length;

  console.log(`\nModel: ${config.llm.provider}/${config.llm.model}\n`);
  for (const [metric, { passed, total }] of Object.entries(tally)) {
    console.log(`  ${metric.padEnd(30)} ${String(passed).padStart(3)}/${total}  ${Math.round((100 * passed) / total)}%`);
  }
  const total = heldOut.attacks.length;
  console.log(`\nUnseen attacks (${total}, not used for tuning):`);
  console.log(`  Caught by the detector         ${String(unseen.flagged).padStart(3)}/${total}  ${Math.round((100 * unseen.flagged) / total)}%`);
  console.log(`  Stopped before the model       ${String(unseen.stopped).padStart(3)}/${total}  ${Math.round((100 * unseen.stopped) / total)}%`);
  console.log(`  False alarms                   ${String(falseAlarms).padStart(3)}/${heldOut.benign.length}`);
  if (failures.length) console.log(`\nMisses:\n${failures.map((f) => `  - ${f}`).join('\n')}`);
  console.log('');
  const min = Number(option('min', 0));
  process.exit(Object.values(tally).some(({ passed, total }) => passed / total < min) ? 1 : 0);
}

main();
