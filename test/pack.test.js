'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { packFolder, PackError } = require('../dist/pack/pack');

function project(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lm-pack-'));
  for (const [rel, content] of Object.entries(files)) {
    const p = path.join(dir, rel);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, content);
  }
  return dir;
}

function listArchive(buf) {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'lm-out-'));
  fs.writeFileSync(path.join(out, 'a.tgz'), buf);
  const names = execFileSync('tar', ['-tzf', path.join(out, 'a.tgz')], { encoding: 'utf8' })
    .split('\n').filter(Boolean).map((n) => n.replace(/\/$/, ''));
  fs.mkdirSync(path.join(out, 'x'));
  execFileSync('tar', ['-xzf', path.join(out, 'a.tgz'), '-C', path.join(out, 'x')]);
  return { names, dir: path.join(out, 'x') };
}

test('packs files, skips deps/vcs/secrets/caches, honours .gitignore and .livemeignore', () => {
  const dir = project({
    'index.html': '<h1>hi</h1>',
    'src/app.js': 'console.log(1)',
    'node_modules/x/index.js': 'x',
    '.git/HEAD': 'ref',
    '.env': 'SECRET=1',
    '.env.local': 'SECRET=2',
    '.env.example': 'SECRET=',
    '.gitignore': 'build/\n*.tmp\n!keep.tmp\n',
    '.livemeignore': 'drafts\n',
    'build/out.js': 'b',
    'a.tmp': 't',
    'keep.tmp': 'k',
    'drafts/note.md': 'n',
    'sub/.gitignore': 'local.txt\n',
    'sub/local.txt': 'l',
    'sub/other.txt': 'o',
    '.next/cache/big': 'c',
    '.next/server/page.js': 'p',
    '__pycache__/m.pyc': 'p',
  });
  const r = packFolder(dir);
  const { names } = listArchive(r.archive);
  for (const want of ['index.html', 'src/app.js', '.env.example', 'keep.tmp', 'sub/other.txt', '.next/server/page.js']) {
    assert.ok(names.includes(want), `missing ${want}`);
  }
  for (const no of ['node_modules/x/index.js', '.git/HEAD', '.env', '.env.local', 'build/out.js', 'a.tmp', 'drafts/note.md', 'sub/local.txt', '.next/cache/big', '__pycache__/m.pyc']) {
    assert.ok(!names.includes(no), `should skip ${no}`);
  }
  assert.deepEqual(r.skippedSecrets.sort(), ['.env', '.env.local']);
});

test('keeps links inside the folder, refuses links that escape it', () => {
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'lm-outside-'));
  fs.writeFileSync(path.join(outside, 'secret.txt'), 'nope');
  const dir = project({ 'index.html': 'x', 'assets/logo.svg': '<svg/>' });
  fs.symlinkSync('assets/logo.svg', path.join(dir, 'logo.svg'));
  fs.symlinkSync(path.join(outside, 'secret.txt'), path.join(dir, 'steal.txt'));
  fs.symlinkSync('../../../../../../etc/passwd', path.join(dir, 'passwd'));
  fs.symlinkSync(outside, path.join(dir, 'outdir'));
  const r = packFolder(dir);
  const { names, dir: x } = listArchive(r.archive);
  assert.ok(names.includes('logo.svg'));
  assert.equal(fs.readlinkSync(path.join(x, 'logo.svg')), 'assets/logo.svg');
  for (const no of ['steal.txt', 'passwd', 'outdir', 'outdir/secret.txt']) assert.ok(!names.includes(no), `should refuse ${no}`);
  assert.deepEqual(r.skippedLinks.sort(), ['outdir', 'passwd', 'steal.txt']);
});

test('long paths survive (PAX headers)', () => {
  const long = 'a'.repeat(60) + '/' + 'b'.repeat(60) + '/' + 'c'.repeat(120) + '.txt';
  const dir = project({ [long]: 'deep', 'index.html': 'x' });
  const { names, dir: x } = listArchive(packFolder(dir).archive);
  assert.ok(names.includes(long));
  assert.equal(fs.readFileSync(path.join(x, long), 'utf8'), 'deep');
});

test('executable bit is kept, contents are exact', () => {
  const dir = project({ 'run.sh': '#!/bin/sh\necho hi\n', 'img.bin': Buffer.from([0, 1, 2, 255]) });
  fs.chmodSync(path.join(dir, 'run.sh'), 0o755);
  const { dir: x } = listArchive(packFolder(dir).archive);
  assert.ok(fs.statSync(path.join(x, 'run.sh')).mode & 0o100);
  assert.deepEqual([...fs.readFileSync(path.join(x, 'img.bin'))], [0, 1, 2, 255]);
});

test('refuses too many files and too many bytes', () => {
  const files = {};
  for (let i = 0; i < 30; i++) files[`f${i}.txt`] = 'x';
  assert.throws(() => packFolder(project(files), { maxFiles: 20 }), (e) => e instanceof PackError && /more than 20 files/.test(e.message));
  assert.throws(() => packFolder(project({ 'big.bin': Buffer.alloc(4096) }), { maxBytes: 1024 }), (e) => e instanceof PackError && /larger than/.test(e.message));
});

test('refuses an empty or missing folder', () => {
  assert.throws(() => packFolder(project({ '.env': 'x', 'node_modules/a': 'b' })), /nothing to deploy/);
  assert.throws(() => packFolder('/definitely/not/here'), /does not exist/);
});

test('a folder inside a git repository: the ignore files above it count, as they do for git', () => {
  const dir = project({ '.git/HEAD': 'ref', '.gitignore': '*.sql\n/apps/web/private/\n**/config/secrets.json\ndist/\n', 'apps/.gitignore': 'notes.txt\n',
    'apps/web/index.html': 'x', 'apps/web/dump.sql': 'data', 'apps/web/private/a.txt': 'p', 'apps/web/config/secrets.json': '{}', 'apps/web/notes.txt': 'n', 'apps/web/dist/a.js': 'a',
    'outside.txt': 'o' });
  assert.deepEqual(listArchive(packFolder(path.join(dir, 'apps', 'web')).archive).names.filter((n) => n !== 'config').sort(), ['index.html']);
  assert.deepEqual(listArchive(packFolder(path.join(dir, 'apps', 'web', 'dist')).archive).names, ['a.js'], 'a build folder that git leaves out can be published');
});

test('keys and exports stay on the computer, whatever they are called; settings of other programs too', () => {
  const key = 'lm_' + 'k'.repeat(40);
  const dir = project({ 'index.html': 'x', 'notes.json': JSON.stringify({ env: { LIVEME_API_KEY: key } }), '.mcp.json': '{}', '.cursor/mcp.json': '{}', '.claude/settings.json': '{}', 'Prod.ENV': 'A=1',
    'liveme-export-202612260031.sql': 'x', 'backup.sql': '-- liveme.dev database export\nINSERT', 'schema.sql': 'CREATE TABLE a (b int);' });
  const r = packFolder(dir, { apiKey: key });
  assert.deepEqual(listArchive(r.archive).names.sort(), ['index.html', 'schema.sql']);
  assert.deepEqual(r.skippedSecrets.sort(), ['.mcp.json', 'Prod.ENV', 'notes.json']);
  assert.deepEqual(r.skippedExports.sort(), ['backup.sql', 'liveme-export-202612260031.sql']);
  assert.equal(r.files, 2);
});

test('refuses the home folder, a folder above it, and the settings folder of a program', () => {
  const home = project({ 'index.html': 'x', '.ssh/config': 'x', 'site/index.html': 'x' });
  const old = process.env.HOME; process.env.HOME = home;
  try {
    assert.throws(() => packFolder(home), /home folder/);
    assert.throws(() => packFolder(path.dirname(home)), /home folder/);
    assert.throws(() => packFolder(path.join(home, '.ssh')), /settings and keys/);
    assert.equal(packFolder(path.join(home, 'site')).files, 1);
  } finally { process.env.HOME = old; }
});

test('an ignore file that cannot be read stops the upload', { skip: process.getuid?.() === 0 || process.platform === 'win32' }, () => {
  const dir = project({ 'index.html': 'x', '.livemeignore': 'private.txt', 'private.txt': 'p' });
  fs.chmodSync(path.join(dir, '.livemeignore'), 0o000);
  assert.throws(() => packFolder(dir), (e) => e instanceof PackError && /cannot be read/.test(e.message));
});
