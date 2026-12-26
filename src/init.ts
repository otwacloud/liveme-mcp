// `npx liveme-mcp init` — connect this computer and set up every AI tool on it, in one command.
//   1. sign in: device flow (RFC 8628) — the terminal shows a code, the person approves it at liveme.dev/device
//      (skipped when this computer is already connected and the key still works)
//   2. add a `liveme` server to each AI tool found: Claude Code (its own CLI), Claude Desktop, Cursor, Windsurf,
//      VS Code. Only the `liveme` entry is added — every other server stays as it was, a backup of each file is
//      written first, and a file that is not valid JSON is left alone.
import { spawn, spawnSync } from 'child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { homedir, hostname, platform } from 'os';
import { dirname, join } from 'path';
import { readCredentials, writeCredentials } from './util/credentials';
import { makeOwnFolder, serverEntry } from './util/entry';
import { DEFAULT_API_URL, normaliseBase } from './util/env';

export type Format = 'mcpServers' | 'vscode';
export interface Target { id: string; label: string; path: string; format: Format }

/** The config files of the desktop AI tools, per operating system. A tool counts as installed when the folder that
 *  holds its config exists — the file itself may not exist yet. */
export function configTargets(home = homedir(), os: NodeJS.Platform = platform(), env: NodeJS.ProcessEnv = process.env): Target[] {
  const appData = env.APPDATA || join(home, 'AppData', 'Roaming');
  const support = os === 'darwin' ? join(home, 'Library', 'Application Support') : os === 'win32' ? appData : (env.XDG_CONFIG_HOME || join(home, '.config'));
  return [
    { id: 'claude-desktop', label: 'Claude Desktop', path: join(support, 'Claude', 'claude_desktop_config.json'), format: 'mcpServers' },
    { id: 'cursor', label: 'Cursor', path: join(home, '.cursor', 'mcp.json'), format: 'mcpServers' },
    { id: 'windsurf', label: 'Windsurf', path: join(home, '.codeium', 'windsurf', 'mcp_config.json'), format: 'mcpServers' },
    { id: 'vscode', label: 'VS Code', path: join(support, 'Code', 'User', 'mcp.json'), format: 'vscode' },
  ];
}

/** Cursor accepts about 40 tools across ALL its servers — its liveme entry offers the core, database and GitHub groups. */
export const CURSOR_TOOLS = 'core,database,git';
/** Adds (or updates) only the `liveme` entry. Returns the new file text, or why it was not changed. */
export function mergeConfig(text: string | null, format: Format, os: NodeJS.Platform = platform(), defaultEnv?: Record<string, string>):
  { text: string; status: 'added' | 'updated' | 'unchanged' } | { error: 'invalid_json' | 'not_an_object' } {
  let cfg: any = {};
  if (text && text.trim()) {
    try { cfg = JSON.parse(text); } catch { return { error: 'invalid_json' }; }
    if (!cfg || typeof cfg !== 'object' || Array.isArray(cfg)) return { error: 'not_an_object' };
  }
  const key = format === 'vscode' ? 'servers' : 'mcpServers';
  const section = cfg[key] && typeof cfg[key] === 'object' && !Array.isArray(cfg[key]) ? cfg[key] : {};
  const before = section.liveme;
  // an env the person set themselves (their own LIVEME_TOOLS, a key) is kept; our default only fills what is missing
  const prevEnv = before && typeof before.env === 'object' && before.env && !Array.isArray(before.env) ? before.env : undefined;
  const { command, args, env: ownEnv } = serverEntry(os);
  const env = defaultEnv || prevEnv || ownEnv ? { ...(defaultEnv ?? {}), ...(prevEnv ?? {}), ...(ownEnv ?? {}) } : undefined;
  const want = { ...(format === 'vscode' ? { type: 'stdio' } : {}), command, args, ...(env ? { env } : {}) };
  if (before && JSON.stringify(before) === JSON.stringify(want)) return { text: text ?? '', status: 'unchanged' };
  cfg[key] = { ...section, liveme: want };
  return { text: JSON.stringify(cfg, null, 2) + '\n', status: before ? 'updated' : 'added' };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** The sign-in address comes from the server and is handed to a program; on Windows that is cmd.exe, which reads & | ^ and %
 *  as commands. Only a plain web address is opened: any other one stays the printed text it already is. */
export function openable(base: string, url: unknown): string | null {
  try {
    const u = new URL(String(url));
    return (u.protocol === 'https:' || u.origin === new URL(base).origin) && /^https?:\/\/[\w.:/?=-]+$/.test(u.href) ? u.href : null;
  } catch { return null; }
}

function openBrowser(url: string | null) {
  if (!url) return;
  const os = platform();
  const [cmd, args] = os === 'darwin' ? ['open', [url]] : os === 'win32' ? ['cmd', ['/c', 'start', '', url]] : ['xdg-open', [url]];
  try { spawn(cmd as string, args as string[], { stdio: 'ignore', detached: true }).on('error', () => undefined).unref(); } catch { /* the URL is printed anyway */ }
}

async function keyWorks(base: string, key: string): Promise<boolean> {
  try { const r = await fetch(`${base}/api/v1/account`, { headers: { Authorization: `Bearer ${key}` } }); return r.ok; } catch { return false; }
}

/** Device flow: prints the code, opens the browser, waits for the approval (10 minutes at most). */
async function signIn(base: string, browser: boolean, out: (s: string) => void): Promise<string | null> {
  const name = `liveme-mcp on ${hostname()}`.slice(0, 60);
  const start = await fetch(`${base}/api/oauth/device/code`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ client_id: 'liveme-mcp', client_name: name }) });
  const d = (await start.json().catch(() => ({}))) as any;
  if (!start.ok || !d.device_code) { process.stderr.write(`Could not start the sign-in (${d.error_description || start.status}).\n`); return null; }
  out(`\nTo connect this computer, open\n\n    ${d.verification_uri}\n\nand confirm this code:\n\n    ${d.user_code}\n\n`);
  if (browser) openBrowser(openable(base, d.verification_uri_complete));
  let interval = Math.max(5, Number(d.interval) || 5) * 1000;
  const end = Date.now() + (Number(d.expires_in) || 600) * 1000;
  while (Date.now() < end) {
    await sleep(interval);
    const r = await fetch(`${base}/api/oauth/token`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:device_code', device_code: d.device_code, client_id: 'liveme-mcp' }) }).catch(() => null);
    const j = (await r?.json().catch(() => ({}))) as any;
    if (r?.ok && j?.access_token) return j.access_token as string;
    if (j?.error === 'authorization_pending') continue;
    if (j?.error === 'slow_down') { interval += 5000; continue; }
    process.stderr.write(j?.error === 'access_denied' ? 'The request was declined in the browser.\n' : j?.error === 'expired_token' ? 'The code expired. Run init again.\n' : `Sign-in failed (${j?.error || r?.status || 'network'}).\n`);
    return null;
  }
  process.stderr.write('The code expired. Run init again.\n');
  return null;
}

type Entry = { command?: string; args?: string[]; env?: Record<string, string> };
/** The entry init wrote before 1.8: it can start a program that belongs to the open project (see util/entry.ts). */
export function isOldEntry(e: Entry | undefined): boolean {
  return /^(cmd \/c )?npx -y liveme-mcp(@latest)?$/.test([e?.command, ...(Array.isArray(e?.args) ? e.args : [])].join(' '));
}

/** Claude Code keeps its own settings; they are changed with its own command — from the home folder, never from
 *  inside a project. Only a missing entry is added, and only the entry init wrote before is replaced. */
function claudeCode(dry: boolean): string | null {
  const win = platform() === 'win32';
  const run = (args: string[]) => spawnSync('claude', win ? args.map((a) => (/[\s&^%]/.test(a) ? `"${a}"` : a)) : args,
    { encoding: 'utf8', timeout: 30000, shell: win, cwd: homedir() });
  const failed = (r: ReturnType<typeof run>, what: string) => `could not ${what} (${(r.stderr || r.stdout || '').trim().split('\n')[0] || 'the claude command failed'})`;
  const has = run(['mcp', 'get', 'liveme']);
  if (has.error || has.status === null) return null;          // Claude Code is not installed
  let old: Entry | undefined;
  try { old = JSON.parse(readFileSync(join(process.env.CLAUDE_CONFIG_DIR || homedir(), '.claude.json'), 'utf8')).mcpServers?.liveme; } catch { /* no settings yet */ }
  if (has.status === 0 && !isOldEntry(old)) return 'already set up';
  const entry = serverEntry();
  const env = Object.entries({ ...(old?.env ?? {}), ...(entry.env ?? {}) }).flatMap(([k, v]) => ['-e', `${k}=${v}`]);
  if (dry) return `would ${old ? 'update' : 'add'} liveme (claude mcp add -s user liveme -- ${entry.command} ${entry.args.join(' ')})`;
  if (old) { const gone = run(['mcp', 'remove', '-s', 'user', 'liveme']); if (gone.status !== 0) return failed(gone, 'update'); }
  const add = run(['mcp', 'add', '-s', 'user', 'liveme', ...env, '--', entry.command, ...entry.args]);
  return add.status === 0 ? (old ? 'updated' : 'added') : failed(add, 'add');
}

/** `liveme-mcp init [--dry-run] [--no-browser] [--relogin] [--only cursor,vscode] [--url …]` */
export async function init(args: string[], out: (s: string) => void = (s) => { process.stdout.write(s); }): Promise<number> {
  const has = (f: string) => args.includes(f);
  const val = (f: string) => { const i = args.indexOf(f); return i >= 0 ? args[i + 1] : undefined; };
  const dry = has('--dry-run');
  const only = (val('--only') || '').split(',').map((s) => s.trim()).filter(Boolean);
  const base = normaliseBase(val('--url') || process.env.LIVEME_API_URL || readCredentials()?.apiUrl || DEFAULT_API_URL);

  // 1. connect this computer
  const saved = readCredentials();
  if (saved?.apiKey && !has('--relogin') && await keyWorks(base, saved.apiKey)) {
    out('This computer is already connected to liveme (run with --relogin to connect again).\n');
  } else if (dry) {
    out('Would sign in with a code at liveme.dev/device.\n');
  } else {
    const key = await signIn(base, !has('--no-browser') && !!process.stdout.isTTY, out);
    if (!key) return 1;
    const p = writeCredentials({ apiKey: key, apiUrl: base === DEFAULT_API_URL ? undefined : base, createdAt: new Date().toISOString() });
    out(`Connected. The key is saved in ${p} (readable only by you).\n`);
  }

  // 2. set up the AI tools on this computer
  if (!dry) makeOwnFolder();
  out(`\n${dry ? 'Would set up' : 'Setting up'} your AI tools:\n`);
  const lines: string[] = [];
  if (!only.length || only.includes('claude-code')) { const r = claudeCode(dry); if (r) lines.push(`  Claude Code      ${r}`); }
  for (const t of configTargets()) {
    if (only.length && !only.includes(t.id)) continue;
    if (!existsSync(dirname(t.path))) continue;                  // not installed
    const current = existsSync(t.path) ? readFileSync(t.path, 'utf8') : null;
    const m = mergeConfig(current, t.format, platform(), t.id === 'cursor' ? { LIVEME_TOOLS: CURSOR_TOOLS } : undefined);
    const label = t.label.padEnd(16);
    if ('error' in m) { lines.push(`  ${label} skipped — ${t.path} is not valid JSON; add the liveme server by hand`); continue; }
    if (m.status === 'unchanged') { lines.push(`  ${label} already set up`); continue; }
    if (dry) { lines.push(`  ${label} would ${m.status === 'added' ? 'add' : 'update'} liveme in ${t.path}`); continue; }
    if (current !== null) copyFileSync(t.path, `${t.path}.bak-liveme`);
    mkdirSync(dirname(t.path), { recursive: true });
    writeFileSync(t.path, m.text);
    lines.push(`  ${label} ${m.status} (${t.path}${current !== null ? `, backup ${t.path}.bak-liveme` : ''})`);
  }
  out(lines.length ? lines.join('\n') + '\n' : '  No supported AI tool found. See https://liveme.dev/docs/mcp for others.\n');
  if (!dry && lines.some((l) => /added|updated/.test(l))) out('\nRestart your AI tool, then ask it: "Publish this folder on liveme."\n');
  return 0;
}
