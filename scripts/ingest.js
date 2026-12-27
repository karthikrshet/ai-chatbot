#!/usr/bin/env node
'use strict';

/**
 * Check your content folder before going live.
 *
 *   npm run ingest                 # report on ./content
 *   npm run ingest -- ./my-docs    # report on another folder
 *   npm run ingest -- --query "shipping cost"   # test retrieval
 */
const path = require('node:path');
const { loadConfig } = require('../src/config');
const { loadKnowledge } = require('../src/knowledge/loader');

const args = process.argv.slice(2);
const qi = args.indexOf('--query');
const query = qi !== -1 ? args.splice(qi, 2)[1] : null;
const config = loadConfig();
const dir = args[0] ? path.resolve(args[0]) : config.content.dir;

async function main() {
  const { index, report } = await loadKnowledge({ ...config.content, dir });

  console.log(`\n📚 Content folder: ${dir}`);
  console.log(`   Files indexed : ${report.files}`);
  console.log(`   Chunks        : ${report.chunks}`);
  if (report.skipped.length) {
    console.log(`\n⏭  Skipped:`);
    report.skipped.forEach((s) => console.log(`   - ${s}`));
  }
  if (report.warnings.length) {
    console.log(`\n⚠️  Warnings:`);
    report.warnings.forEach((w) => console.log(`   - ${w}`));
  }

  if (query) {
    console.log(`\n🔎 Top results for "${query}":`);
    const results = index.search(query, { topK: config.content.topK });
    if (!results.length) console.log('   (no matches - the bot would answer with the fallback message)');
    results.forEach((r, i) => {
      console.log(`\n   ${i + 1}. ${r.title}${r.heading ? ' › ' + r.heading : ''}  (score ${r.score})`);
      console.log('      ' + r.text.replace(/\s+/g, ' ').slice(0, 160) + '…');
    });
  }
  console.log('');
  process.exit(report.files === 0 ? 1 : 0);
}

main();
