#!/usr/bin/env node
'use strict';

/** Dependency-free lint: syntax-check every JS file and flag risky patterns. */
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..');
const DIRS = ['src', 'scripts', 'test', 'public'];
const SELF = 'scripts/lint.js';
const RISKY = [
  { re: /\beval\s*\(/, msg: 'eval() is not allowed' },
  { re: /new Function\s*\(/, msg: 'new Function() is not allowed' },
  { re: /child_process/, msg: 'child_process outside scripts/', allow: /^scripts\// },
  { re: /console\.log\(/, msg: 'use the logger instead of console.log', allow: /^(scripts|test)\// },
];

let failed = 0;
function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      // Built from dashboard/, which its own build checks.
      if (full !== path.join(ROOT, 'public', 'admin')) walk(full);
    }
    else if (e.name.endsWith('.js')) check(full);
  }
}

function check(file) {
  const rel = path.relative(ROOT, file).split(path.sep).join('/');
  try {
    execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
  } catch (err) {
    failed++;
    console.error(`✖ ${rel}: syntax error\n${err.stderr}`);
    return;
  }
  const src = fs.readFileSync(file, 'utf8');
  for (const r of RISKY) {
    if (rel === SELF || (r.allow && r.allow.test(rel))) continue;
    if (r.re.test(src)) {
      failed++;
      console.error(`✖ ${rel}: ${r.msg}`);
    }
  }
}

DIRS.forEach((d) => fs.existsSync(path.join(ROOT, d)) && walk(path.join(ROOT, d)));
if (failed) {
  console.error(`\n${failed} problem(s) found.`);
  process.exit(1);
}
console.log('✔ lint passed');
