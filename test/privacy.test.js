'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { redactPII } = require('../src/security/pii');
const { createStore } = require('../src/storage/store');

const DAY = 86_400_000;
const message = (extra) => ({ id: String(Math.random()), bot: 'default', conversation: 'conv-0001', status: 'answered', question: 'q', answer: 'a', ...extra });

test('masks emails, phone numbers and card numbers', () => {
  assert.equal(redactPII('I am a.b+c@mail.example.co.in'), 'I am [email]');
  assert.equal(redactPII('call +91 98765 43210 or (503) 555-0142'), 'call [phone] or [phone]');
  assert.equal(redactPII('card 4242 4242 4242 4242'), 'card [card]');
});

test('leaves prices, dates and short order numbers alone', () => {
  const text = 'Order 1234567 on 2026-12-14 cost $1,299.00 for 340 g';
  assert.equal(redactPII(text), text);
});

test('basic mode never stores message text or conversation ids', () => {
  const store = createStore({ mode: 'basic' });
  store.recordMessage(message({ status: 'unanswered', question: 'my secret question' }));
  assert.equal(store.stats('default').unanswered, 1);
  assert.deepEqual(store.unanswered('default'), []);
  assert.deepEqual(store.conversations('default'), []);
});

test('off mode stores nothing', () => {
  const store = createStore({ mode: 'off' });
  store.recordMessage(message());
  assert.equal(store.stats('default').messages, 0);
});

test('full mode masks personal data before saving', () => {
  const store = createStore({ mode: 'full' });
  store.recordMessage(message({ question: 'email me at me@example.com' }));
  assert.equal(store.conversation('default', 'conv-0001')[0].question, 'email me at [email]');
});

test('groups unanswered questions and hides resolved ones', () => {
  const store = createStore({ mode: 'full' });
  for (const question of ['Do you ship to Japan?', 'do you ship to japan', 'Do you sell tea?']) {
    store.recordMessage(message({ status: 'unanswered', question }));
  }
  assert.deepEqual(store.unanswered('default').map((q) => q.count), [2, 1]);
  store.resolveQuestion('default', 'Do you ship to Japan?');
  assert.deepEqual(store.unanswered('default').map((q) => q.question), ['Do you sell tea?']);
});

test('deletes records after the retention period', () => {
  let now = Date.now();
  const store = createStore({ mode: 'full', retentionDays: 30, now: () => now });
  store.recordMessage(message());
  store.addLead({ id: 'l1', bot: 'default', email: 'a@b.example', message: 'hi' });
  now += 31 * DAY;
  store.recordMessage(message());
  assert.equal(store.purge(), 2);
  assert.equal(store.stats('default', 365).messages, 1);
});

test('erases one visitor completely', () => {
  const store = createStore({ mode: 'full' });
  store.recordMessage(message());
  store.addLead({ id: 'l1', bot: 'default', email: 'a@b.example', message: 'hi', conversation: 'conv-0001' });
  store.recordMessage(message({ conversation: 'conv-0002' }));
  assert.equal(store.deleteConversation('default', 'conv-0001'), 2);
  assert.equal(store.conversations('default').length, 1);
  assert.equal(store.leads('default').length, 0);
});

test('keeps data across restarts in a private file', () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'store-')), 'nested', 'chat.db');
  const first = createStore({ file, mode: 'full' });
  first.recordMessage(message());
  first.putVectors([['k', Float32Array.of(0.25, -1)]]);
  first.close();
  const second = createStore({ file, mode: 'full' });
  assert.equal(second.stats('default').messages, 1);
  assert.deepEqual([...second.getVector('k')], [0.25, -1]);
  assert.equal(fs.statSync(file).mode & 0o077, 0);
  second.close();
});
