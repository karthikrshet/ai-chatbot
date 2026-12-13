'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { originAllowed } = require('../src/security/cors');

test('allows everything when list is empty (dev)', () => {
  assert.equal(originAllowed('https://x.example', []), true);
});

test('exact origin match', () => {
  assert.equal(originAllowed('https://shop.example', ['https://shop.example']), true);
  assert.equal(originAllowed('https://evil.example', ['https://shop.example']), false);
  assert.equal(originAllowed('https://shop.example.evil.com', ['https://shop.example']), false);
});

test('wildcard subdomains require https', () => {
  assert.equal(originAllowed('https://blog.shop.example', ['*.shop.example']), true);
  assert.equal(originAllowed('https://shop.example', ['*.shop.example']), true);
  assert.equal(originAllowed('http://blog.shop.example', ['*.shop.example']), false);
  assert.equal(originAllowed('https://evilshop.example', ['*.shop.example']), false);
});

test('requests without Origin are allowed (rate limit still applies)', () => {
  assert.equal(originAllowed(undefined, ['https://shop.example']), true);
});
