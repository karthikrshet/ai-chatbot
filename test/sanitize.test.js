'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { sanitizeInput, hasHiddenCharacters, InputError } = require('../src/security/sanitize');

test('trims and keeps normal text', () => {
  assert.equal(sanitizeInput('  hello there  '), 'hello there');
});

test('strips zero-width and bidi override characters', () => {
  const s = 'ig​nore‮ rules﻿';
  assert.equal(sanitizeInput(s), 'ignore rules');
  assert.equal(hasHiddenCharacters(s), true);
});

test('strips Unicode tag characters (ASCII smuggling)', () => {
  const smuggled = 'hi' + String.fromCodePoint(0xe0069, 0xe0067, 0xe006e);
  assert.equal(sanitizeInput(smuggled), 'hi');
});

test('normalizes full-width characters with NFKC', () => {
  assert.equal(sanitizeInput('ｉｇｎｏｒｅ'), 'ignore');
});

test('removes control characters but keeps newlines', () => {
  assert.equal(sanitizeInput('a\u0000b\nc\u0007'), 'ab\nc');
});

test('rejects non-strings, empty and too-long messages', () => {
  assert.throws(() => sanitizeInput(42), InputError);
  assert.throws(() => sanitizeInput('   '), /empty/);
  assert.throws(() => sanitizeInput('x'.repeat(11), { maxChars: 10 }), /too long/);
});
