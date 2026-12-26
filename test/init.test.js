'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { configTargets, mergeConfig, isOldEntry } = require('../dist/init');
const { ownFolder, serverEntry } = require('../dist/util/entry');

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
  assert.deepEqual(serverEntry('win32', 'C:\\Users\\a\\.config\\liveme'), { command: 'cmd', args: ['/c', 'npx', '-y', '--prefix=C:\\Users\\a\\.config\\liveme', 'liveme-mcp@latest'], env: { NoDefaultCurrentDirectoryInExePath: '1' } });
});

test('merging adds only the liveme entry, keeps every other server, and is idempotent', () => {
  const existing = JSON.stringify({ mcpServers: { github: { command: 'gh-mcp' } }, theme: 'dark' });
  const r = mergeConfig(existing, 'mcpServers', 'linux');
  assert.equal(r.status, 'added');
  const j = JSON.parse(r.text);
  assert.deepEqual(j.mcpServers.github, { command: 'gh-mcp' });
  assert.deepEqual(j.mcpServers.liveme, { command: 'npx', args: ['-y', `--prefix=${ownFolder()}`, 'liveme-mcp@latest'] });
  assert.equal(j.theme, 'dark');
  assert.equal(mergeConfig(r.text, 'mcpServers', 'linux').status, 'unchanged');
  assert.equal(mergeConfig(JSON.stringify({ mcpServers: { liveme: { command: 'old' } } }), 'mcpServers', 'linux').status, 'updated');
  assert.deepEqual(JSON.parse(mergeConfig(null, 'vscode', 'linux').text), { servers: { liveme: { type: 'stdio', command: 'npx', args: ['-y', `--prefix=${ownFolder()}`, 'liveme-mcp@latest'] } } });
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
    if (u.pathname === '/api/oauth/device/code') return new Response(JSON.stringify({ device_code: 'dev', user_code: 'ABCD-EFGH', verification_uri: 'https://liveme.dev/device', verification_uri_complete: 'https://liveme.dev/device?code=ABCD-EFGH', expires_in: 600, interval: 5 }), { status: 200 });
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
  assert.equal(b.mcpServers.liveme.args[1], `--prefix=${ownFolder()}`, 'the old start command is replaced');
  const c = JSON.parse(mergeConfig(null, 'mcpServers', 'linux').text);
  assert.equal(c.mcpServers.liveme.env, undefined, 'other apps: no env block');
});

test('the start command never comes from the project that is open: npx works from the own folder', () => {
  assert.match(ownFolder(), /[\\/]liveme$/);
  assert.deepEqual(serverEntry('linux', '/home/a/.config/liveme'), { command: 'npx', args: ['-y', '--prefix=/home/a/.config/liveme', 'liveme-mcp@latest'] });
  const win = JSON.parse(mergeConfig(null, 'mcpServers', 'win32', { LIVEME_TOOLS: 'core' }).text).mcpServers.liveme;
  assert.deepEqual(win.env, { LIVEME_TOOLS: 'core', NoDefaultCurrentDirectoryInExePath: '1' });
  for (const e of [{ command: 'npx', args: ['-y', 'liveme-mcp'] }, { command: 'npx', args: ['-y', 'liveme-mcp@latest'] }, { command: 'cmd', args: ['/c', 'npx', '-y', 'liveme-mcp'] }]) assert.equal(isOldEntry(e), true);
  for (const e of [undefined, {}, serverEntry('linux'), serverEntry('win32'), { type: 'http', url: 'https://liveme.dev/mcp' }, { command: 'npx', args: ['-y', 'liveme-mcp@1.6.0'] }, { command: 'node', args: ['/my/liveme-mcp'] }]) assert.equal(isOldEntry(e), false);
});

test('Claude Code: its command runs from the home folder; the old entry is replaced, any other is left alone', { skip: process.platform === 'win32' }, async () => {
  const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lm-cc-')));
  const bin = path.join(home, 'bin'), log = path.join(home, 'log');
  fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, 'claude'), `#!/bin/sh\necho "$PWD|$*" >> "${log}"\n[ "$2" != get ] || grep -q '"liveme"' "$HOME/.claude.json" 2>/dev/null\n`, { mode: 0o755 });
  const old = { HOME: process.env.HOME, PATH: process.env.PATH, XDG: process.env.XDG_CONFIG_HOME, CC: process.env.CLAUDE_CONFIG_DIR, fetch: global.fetch };
  Object.assign(process.env, { HOME: home, PATH: `${bin}:${old.PATH}` }); delete process.env.XDG_CONFIG_HOME; delete process.env.CLAUDE_CONFIG_DIR;
  global.fetch = async () => new Response('{}', { status: 200 });   // the saved key works
  const run = async (entry) => {
    fs.rmSync(log, { force: true });
    if (entry) fs.writeFileSync(path.join(home, '.claude.json'), JSON.stringify({ mcpServers: { liveme: entry } })); else fs.rmSync(path.join(home, '.claude.json'), { force: true });
    const out = [];
    assert.equal(await require('../dist/init').init(['--only', 'claude-code'], (s) => out.push(s)), 0);
    return { out: out.join(''), calls: fs.readFileSync(log, 'utf8').trim().split('\n') };
  };
  try {
    require('../dist/util/credentials').writeCredentials({ apiKey: 'lm_' + 'a'.repeat(40) });
    const start = `npx -y --prefix=${home}/.config/liveme liveme-mcp@latest`;
    const fresh = await run(null);
    assert.match(fresh.out, /Claude Code\s+added/);
    assert.deepEqual(fresh.calls, [`${home}|mcp get liveme`, `${home}|mcp add -s user liveme -- ${start}`]);
    const was = await run({ command: 'npx', args: ['-y', 'liveme-mcp'], env: { LIVEME_TOOLS: 'core' } });
    assert.match(was.out, /Claude Code\s+updated/);
    assert.deepEqual(was.calls.slice(1), [`${home}|mcp remove -s user liveme`, `${home}|mcp add -s user liveme -e LIVEME_TOOLS=core -- ${start}`]);
    const hosted = await run({ type: 'http', url: 'https://liveme.dev/mcp' });
    assert.match(hosted.out, /Claude Code\s+already set up/);
    assert.equal(hosted.calls.length, 1);
  } finally {
    process.env.HOME = old.HOME; process.env.PATH = old.PATH; global.fetch = old.fetch;
    if (old.XDG !== undefined) process.env.XDG_CONFIG_HOME = old.XDG;
    if (old.CC !== undefined) process.env.CLAUDE_CONFIG_DIR = old.CC;
  }
});

test('only a plain web address is handed to the program that opens the browser', () => {
  const { openable } = require('../dist/init');
  const base = 'https://liveme.dev';
  assert.equal(openable(base, 'https://liveme.dev/device?code=BCDF-GHJK'), 'https://liveme.dev/device?code=BCDF-GHJK');
  assert.equal(openable('http://localhost:3810', 'http://localhost:3810/device?code=BCDF-GHJK'), 'http://localhost:3810/device?code=BCDF-GHJK');
  for (const bad of ['https://liveme.dev/device?code=A&calc.exe', 'https://liveme.dev/device?code=A|calc', 'https://liveme.dev/device?code=%PATH%', 'https://liveme.dev/device^&calc',
    'https://liveme.dev/"&calc&"', 'http://liveme.dev/device', 'file:///C:/Windows/System32/calc.exe', 'calc.exe', 'javascript:alert(1)', '--help', '', undefined, null, {}]) assert.equal(openable(base, bad), null, String(bad));
});
