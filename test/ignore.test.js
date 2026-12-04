'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { parseIgnore, isIgnored, isSecretFile } = require('../dist/pack/ignore');

test('gitignore semantics', () => {
  const r = parseIgnore('# c\n\n*.log\n/root-only.txt\ndocs/*.md\n**/gen\ntmp/\n!important.log\n');
  assert.equal(isIgnored(r, 'a/b/x.log', false), true);
  assert.equal(isIgnored(r, 'important.log', false), false);
  assert.equal(isIgnored(r, 'root-only.txt', false), true);
  assert.equal(isIgnored(r, 'sub/root-only.txt', false), false);
  assert.equal(isIgnored(r, 'docs/a.md', false), true);
  assert.equal(isIgnored(r, 'docs/deep/a.md', false), false);
  assert.equal(isIgnored(r, 'x/y/gen', true), true);
  assert.equal(isIgnored(r, 'tmp', true), true);
  assert.equal(isIgnored(r, 'tmp', false), false);
});

test('nested ignore files apply only below their folder', () => {
  const r = parseIgnore('secret.txt\n', 'pkg');
  assert.equal(isIgnored(r, 'pkg/secret.txt', false), true);
  assert.equal(isIgnored(r, 'pkg/a/secret.txt', false), true);
  assert.equal(isIgnored(r, 'secret.txt', false), false);
  assert.equal(isIgnored(r, 'pkgx/secret.txt', false), false);
});

test('secret file names', () => {
  for (const n of ['.env', '.env.local', '.env.production', '.npmrc', 'server.key', 'cert.pem']) assert.equal(isSecretFile(n), true, n);
  for (const n of ['.env.example', '.env.sample', 'env.js', 'index.html']) assert.equal(isSecretFile(n), false, n);
});
