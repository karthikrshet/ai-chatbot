'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'widget.js'), 'utf8');
const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

test('widget never uses innerHTML / outerHTML / insertAdjacentHTML / document.write', () => {
  for (const sink of ['innerHTML', 'outerHTML', 'insertAdjacentHTML', 'document.write']) {
    assert.ok(!code.includes(sink), `widget must not use ${sink}`);
  }
});

test('widget never uses eval-like APIs', () => {
  assert.ok(!/\beval\s*\(|new Function\s*\(|setTimeout\(\s*['"]/.test(code));
});

test('widget renders inside a closed shadow root', () => {
  assert.match(code, /attachShadow\(\{\s*mode:\s*'closed'\s*\}\)/);
});

test('widget links are restricted to http(s) and use noopener', () => {
  assert.match(code, /u\.protocol === 'http:' \|\| u\.protocol === 'https:'/);
  assert.match(code, /noopener noreferrer/);
});

test('widget does not send cookies to the chat server', () => {
  assert.match(code, /credentials:\s*'omit'/);
});

test('widget color option is validated', () => {
  assert.match(code, /\^#\[0-9a-f\]\{3,8\}\$/);
});
