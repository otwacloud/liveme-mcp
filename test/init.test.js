'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { configTargets, mergeConfig, serverEntry } = require('../dist/init');

test('config locations per operating system', () => {
  const mac = Object.fromEntries(configTargets('/Users/a', 'darwin', {}).map((t) => [t.id, t.path]));
  assert.equal(mac['claude-desktop'], '/Users/a/Library/Application Support/Claude/claude_desktop_config.json');
  assert.equal(mac.vscode, '/Users/a/Library/Application Support/Code/User/mcp.json');
  assert.equal(mac.cursor, '/Users/a/.cursor/mcp.json');
  const lin = Object.fromEntries(configTargets('/home/a', 'linux', {}).map((t) => [t.id, t.path]));
  assert.equal(lin['claude-desktop'], '/home/a/.config/Claude/claude_desktop_config.json');
  assert.equal(lin.windsurf, '/home/a/.codeium/windsurf/mcp_config.json');
  const win = Object.fromEntries(configTargets('C:\\Users\\a', 'win32', { APPDATA: 'C:\\Users\\a\\AppData\\Roaming' }).map((t) => [t.id, t.path]));
  assert.match(win['claude-desktop'], /Roaming[\\/]Claude[\\/]claude_desktop_config\.json$/);
  assert.deepEqual(serverEntry('win32'), { command: 'cmd', args: ['/c', 'npx', '-y', 'liveme-mcp'] });
});

test('merging adds only the liveme entry, keeps every other server, and is idempotent', () => {
  const existing = JSON.stringify({ mcpServers: { github: { command: 'gh-mcp' } }, theme: 'dark' });
  const r = mergeConfig(existing, 'mcpServers', 'linux');
  assert.equal(r.status, 'added');
  const j = JSON.parse(r.text);
  assert.deepEqual(j.mcpServers.github, { command: 'gh-mcp' });
  assert.deepEqual(j.mcpServers.liveme, { command: 'npx', args: ['-y', 'liveme-mcp'] });
  assert.equal(j.theme, 'dark');
  assert.equal(mergeConfig(r.text, 'mcpServers', 'linux').status, 'unchanged');
  assert.equal(mergeConfig(JSON.stringify({ mcpServers: { liveme: { command: 'old' } } }), 'mcpServers', 'linux').status, 'updated');
  assert.deepEqual(JSON.parse(mergeConfig(null, 'vscode', 'linux').text), { servers: { liveme: { type: 'stdio', command: 'npx', args: ['-y', 'liveme-mcp'] } } });
  assert.deepEqual(mergeConfig('{ not json', 'mcpServers'), { error: 'invalid_json' });
  assert.deepEqual(mergeConfig('[1]', 'mcpServers'), { error: 'not_an_object' });
});

test('init: device sign-in, key saved 0600, Cursor set up with a backup, nothing else touched', async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'lm-init-'));
  fs.mkdirSync(path.join(home, '.cursor'));
  const cursorFile = path.join(home, '.cursor', 'mcp.json');
  fs.writeFileSync(cursorFile, JSON.stringify({ mcpServers: { other: { command: 'x' } } }));
  const oldHome = process.env.HOME, oldXdg = process.env.XDG_CONFIG_HOME, oldFetch = global.fetch, oldTimeout = global.setTimeout;
  process.env.HOME = home; delete process.env.XDG_CONFIG_HOME;
  let polls = 0; const calls = [];
  global.fetch = async (url, init) => {
    const u = new URL(url); calls.push(u.pathname);
    if (u.pathname === '/api/oauth/device/code') return new Response(JSON.stringify({ device_code: 'dev', user_code: 'ABCD-EFGH', verification_uri: 'https://liveme.cloud/device', verification_uri_complete: 'https://liveme.cloud/device?code=ABCD-EFGH', expires_in: 600, interval: 5 }), { status: 200 });
    if (u.pathname === '/api/oauth/token') {
      assert.equal(new URLSearchParams(init.body).get('grant_type'), 'urn:ietf:params:oauth:grant-type:device_code');
      return ++polls < 2 ? new Response(JSON.stringify({ error: 'authorization_pending' }), { status: 400 }) : new Response(JSON.stringify({ access_token: 'lm_' + 'a'.repeat(40), token_type: 'Bearer' }), { status: 200 });
    }
    return new Response('{}', { status: 404 });
  };
  global.setTimeout = (fn, ms, ...a) => oldTimeout(fn, ms >= 5000 ? 1 : ms, ...a); // the 5 s poll interval only
  const out = [];
  try {
    delete require.cache[require.resolve('../dist/init')];
    const { init } = require('../dist/init');
    const code = await init(['--only', 'cursor', '--no-browser'], (s) => out.push(String(s)));
    assert.equal(code, 0);
  } finally {
    global.fetch = oldFetch; global.setTimeout = oldTimeout;
    process.env.HOME = oldHome; if (oldXdg !== undefined) process.env.XDG_CONFIG_HOME = oldXdg;
  }
  const creds = path.join(home, '.config', 'liveme', 'credentials.json');
  assert.equal(JSON.parse(fs.readFileSync(creds, 'utf8')).apiKey, 'lm_' + 'a'.repeat(40));
  assert.equal(fs.statSync(creds).mode & 0o777, 0o600);
  const cfg = JSON.parse(fs.readFileSync(cursorFile, 'utf8'));
  assert.deepEqual(Object.keys(cfg.mcpServers).sort(), ['liveme', 'other']);
  assert.ok(fs.existsSync(cursorFile + '.bak-liveme'), 'backup written');
  assert.ok(out.join('').includes('ABCD-EFGH'), 'the code is shown');
  assert.deepEqual(calls.filter((c) => c === '/api/oauth/device/code').length, 1);
});

test('Cursor gets the smaller tool set; an env the person set is kept', () => {
  const { mergeConfig, CURSOR_TOOLS } = require('../dist/init');
  const a = JSON.parse(mergeConfig(null, 'mcpServers', 'linux', { LIVEME_TOOLS: CURSOR_TOOLS }).text);
  assert.equal(a.mcpServers.liveme.env.LIVEME_TOOLS, 'core,database,git');
  const mine = JSON.stringify({ mcpServers: { liveme: { command: 'npx', args: ['-y', 'liveme-mcp'], env: { LIVEME_TOOLS: 'core' } } } });
  const b = JSON.parse(mergeConfig(mine, 'mcpServers', 'linux', { LIVEME_TOOLS: CURSOR_TOOLS }).text);
  assert.equal(b.mcpServers.liveme.env.LIVEME_TOOLS, 'core');
  const c = JSON.parse(mergeConfig(null, 'mcpServers', 'linux').text);
  assert.equal(c.mcpServers.liveme.env, undefined, 'other apps: no env block');
});
