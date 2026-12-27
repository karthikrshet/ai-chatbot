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
  assert.ok(code.includes('/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(color)'));
});

test('every language has every text', () => {
  const start = src.indexOf('var TEXT = {') + 'var TEXT = '.length;
  const TEXT = require('node:vm').runInNewContext(`(${src.slice(start, src.indexOf('\n  };', start) + 4)})`);
  const keys = Object.keys(TEXT.en).sort();
  for (const [lang, texts] of Object.entries(TEXT)) {
    assert.deepEqual(Object.keys(texts).sort(), keys, lang);
    for (const key of keys) assert.ok(texts[key].trim(), `${lang}.${key}`);
  }
});

test('widget stays small', () => {
  const size = require('node:zlib').gzipSync(src).length;
  assert.ok(size < 20_000, `gzipped size is ${size} bytes`);
});
