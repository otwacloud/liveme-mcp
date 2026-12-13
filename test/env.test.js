'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { normaliseBase, DEFAULT_API_URL } = require('../dist/util/env');

test('the default address is liveme.dev', () => {
  assert.equal(DEFAULT_API_URL, 'https://liveme.dev');
});

test('an address saved before the move to liveme.dev is sent to liveme.dev', () => {
  assert.equal(normaliseBase('https://liveme.cloud'), 'https://liveme.dev');
  assert.equal(normaliseBase('https://liveme.cloud/'), 'https://liveme.dev');
  assert.equal(normaliseBase('https://www.liveme.cloud'), 'https://liveme.dev');
  assert.equal(normaliseBase('https://LiveMe.cloud/api'), 'https://liveme.dev/api');
});

test('other addresses are kept as they are', () => {
  assert.equal(normaliseBase(' https://liveme.dev/ '), 'https://liveme.dev');
  assert.equal(normaliseBase('http://127.0.0.1:3810'), 'http://127.0.0.1:3810');
  assert.equal(normaliseBase('https://liveme.cloud.example.com'), 'https://liveme.cloud.example.com');
});
