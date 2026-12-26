'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { parseIgnore, isIgnored, isLivemeExport, isSecretFile, rulesFromAbove } = require('../dist/pack/ignore');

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
  for (const n of ['.env', '.env.local', '.env.production', '.npmrc', 'server.key', 'cert.pem', '.ENV', 'Server.KEY', 'prod.env', '.envrc', '.mcp.json', '.netrc', '.pgpass',
    '.git-credentials', 'store.jks', 'cert.pfx', 'putty.ppk', 'AuthKey_1.p8', 'id_ed25519', 'id_rsa', 'claude_desktop_config.json']) assert.equal(isSecretFile(n), true, n);
  for (const n of ['.env.example', '.env.sample', 'example.env', 'env.js', 'index.html', 'environment.ts', 'keys.js', 'monkey', 'id_card.html', 'mcp.json']) assert.equal(isSecretFile(n), false, n);
});

test('**/folder/file rules, a line git cannot read either, liveme\'s own exports', () => {
  const r = parseIgnore('**/config/secrets.json\n[z-a]\n*.sql\nlogs/**\n');
  assert.equal(isIgnored(r, 'config/secrets.json', false), true);
  assert.equal(isIgnored(r, 'app/config/secrets.json', false), true);
  assert.equal(isIgnored(r, 'app/secrets.json', false), false);
  assert.equal(isIgnored(r, 'a/dump.sql', false), true, 'the rules after a bad line still count');
  assert.equal(isIgnored(r, 'logs/a/b.txt', false), true);
  for (const n of ['liveme-export-202612260031.sql', 'liveme-export-202612260031-ab12cd34.sql', 'liveme-export-1.sql.gz', 'liveme-export-1.sql.part', 'liveme-statistics-2026-12.csv']) assert.equal(isLivemeExport(n), true, n);
  for (const n of ['schema.sql', 'liveme-export.md', 'data.csv']) assert.equal(isLivemeExport(n), false, n);
});

test('rules of the folders above: names still count; the rule that leaves out the chosen folder itself does not', () => {
  const here = (text, folder, rel, isDir = false) => isIgnored(rulesFromAbove(parseIgnore(text), folder), `${folder}/${rel}`, isDir);
  assert.equal(here('*.sql\nconfig/keys.json\n', 'apps/web', 'dump.sql'), true);
  assert.equal(here('apps/web/private/\n', 'apps/web', 'private', true), true);
  assert.equal(here('dist/\n*.map\n', 'dist', 'index.html'), false, 'the person chose the build folder');
  assert.equal(here('dist/\n*.map\n', 'dist', 'a.js.map'), true);
  assert.equal(here('/build/*\n', 'build', 'index.html'), false);
  assert.equal(here('*\n!apps/\n', 'apps', 'index.html'), true, 'a folder that is not left out keeps every rule');
});
