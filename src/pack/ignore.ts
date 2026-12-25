/**
 * A small .gitignore matcher (the subset projects actually use): comments, blank lines, `!` negation,
 * trailing `/` (directories only), leading `/` or an inner `/` (anchored to the file's directory),
 * `*`, `?`, `**`, and `[...]` classes. Rules are evaluated in order; the last match wins.
 */
export interface IgnoreRule {
  /** Directory (relative to the project root, '' = root) the rule file lives in. */
  base: string;
  negate: boolean;
  dirOnly: boolean;
  anchored: boolean;
  regex: RegExp;
}

function globToRegex(glob: string): string {
  let out = '';
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === '*') {
      if (glob[i + 1] === '*') {
        const prevSlash = i === 0 || glob[i - 1] === '/';
        const nextSlash = glob[i + 2] === '/';
        if (prevSlash && nextSlash) { out += '(?:.*/)?'; i += 2; continue; }
        out += '.*'; i += 1; continue;
      }
      out += '[^/]*';
    } else if (c === '?') {
      out += '[^/]';
    } else if (c === '[') {
      const end = glob.indexOf(']', i + 1);
      if (end === -1) { out += '\\['; continue; }
      let cls = glob.slice(i + 1, end);
      if (cls.startsWith('!')) cls = '^' + cls.slice(1);
      out += '[' + cls.replace(/\\/g, '\\\\') + ']';
      i = end;
    } else if (c === '\\' && i + 1 < glob.length) {
      out += '\\' + glob[++i];
    } else {
      out += c.replace(/[.+^${}()|]/g, '\\$&');
    }
  }
  return out;
}

export function parseIgnore(text: string, base = ''): IgnoreRule[] {
  const rules: IgnoreRule[] = [];
  for (const raw of text.split(/\r?\n/)) {
    let line = raw.replace(/(?<!\\)\s+$/, '');
    if (!line || line.startsWith('#')) continue;
    let negate = false;
    if (line.startsWith('!')) { negate = true; line = line.slice(1); }
    else if (line.startsWith('\\!') || line.startsWith('\\#')) line = line.slice(1);
    let dirOnly = false;
    if (line.endsWith('/')) { dirOnly = true; line = line.replace(/\/+$/, ''); }
    if (!line) continue;
    const anchored = line.startsWith('/') || line.includes('/');
    if (line.startsWith('/')) line = line.slice(1);
    // a leading `**/` becomes "any folders, or none" and is matched against the whole path like every rule with a slash
    let regex: RegExp;
    try { regex = new RegExp('^' + globToRegex(line) + '$'); } catch { continue; } // e.g. `[z-a]`: matches nothing in git either — the other rules stay
    rules.push({ base, negate, dirOnly, anchored, regex });
  }
  return rules;
}

/** What a rule is matched against: the path below the rule file's folder, or only the name for a rule without a slash. */
function matches(r: IgnoreRule, relPath: string, isDir: boolean): boolean {
  if (r.base && !relPath.startsWith(r.base + '/')) return false;
  if (r.dirOnly && !isDir) return false;
  const local = r.base ? relPath.slice(r.base.length + 1) : relPath;
  return !!local && r.regex.test(r.anchored ? local : local.split('/').pop() || local);
}

/**
 * Decide whether `relPath` (POSIX, relative to the project root) is ignored. Directories that are ignored are
 * never descended into by the walker, so a file inside an ignored directory is not re-checked here.
 */
export function isIgnored(rules: IgnoreRule[], relPath: string, isDir: boolean): boolean {
  let ignored = false;
  for (const r of rules) if (matches(r, relPath, isDir)) ignored = !r.negate;
  return ignored;
}

/**
 * The rules of the folders ABOVE the published one (`folder` is relative to the repository). When the person publishes
 * a folder the repository leaves out as a whole (`dist/`, `/build/*`), the rule that names the folder is dropped —
 * they chose it — and every rule for single names (`*.sql`, `config/secrets.json`) still counts.
 */
export function rulesFromAbove(rules: IgnoreRule[], folder: string): IgnoreRule[] {
  const parts = folder.split('/');
  const leftOut = parts.some((_, i) => isIgnored(rules, parts.slice(0, i + 1).join('/'), true));
  const any = (r: IgnoreRule, path: string) => matches(r, path, false) || matches(r, path, true);
  const here = `${folder}/\u0001`;                                                    // stands for any file in the folder
  const elsewhere = (r: IgnoreRule) => `${r.base ? `${r.base}/` : ''}\u0002/\u0001`;    // and for any file in some other one
  return rules.filter((r) => r.negate || !any(r, here) || (!leftOut && any(r, elsewhere(r))));
}

/** The settings of command-line tools and AI apps: they hold keys (an MCP config carries the liveme key itself). */
export const PRIVATE_DIRS = new Set([
  '.config', '.ssh', '.aws', '.azure', '.gnupg', '.kube', '.cursor', '.claude', '.codex', '.codeium', '.windsurf', '.gemini',
  '.kimi-code', '.roo', '.kilocode', '.zed', '.continue', '.junie', '.trae', '.amazonq', '.qwen', '.opencode',
]);

/** Always skipped, whatever the project's ignore files say: dependencies, VCS data, caches, private settings. */
export const ALWAYS_SKIP_DIRS = new Set([
  'node_modules', '.git', '.hg', '.svn', '.venv', 'venv', '__pycache__', '.pytest_cache', '.mypy_cache',
  '.ruff_cache', '.cache', '.parcel-cache', '.turbo', '.vercel', '.netlify', '.idea', '.vscode', '.bundle',
  ...[...PRIVATE_DIRS].filter((d) => d !== '.config'),   // a project may keep its own files in .config
]);

/** Paths (relative) skipped as directories wherever they appear under a project — build caches. */
// (Rust's target/debug + target/release and Bundler's vendor/bundle are rebuilt on deploy — and can be gigabytes)
export const ALWAYS_SKIP_SUBPATHS = ['.next/cache', '.nuxt/cache', '.svelte-kit/output/.cache', 'target/debug', 'target/release', 'vendor/bundle'];

const SECRET_NAMES = new Set(['.env', '.envrc', '.npmrc', '.pypirc', '.netrc', '_netrc', '.git-credentials', '.htpasswd', '.pgpass', '.my.cnf', '.mcp.json', 'claude_desktop_config.json']);
const ENV_EXAMPLES = new Set(['.env.example', '.env.sample', 'example.env', 'sample.env']);
const SECRET_ENDINGS = /\.(env|pem|key|p12|pfx|p8|jks|keystore|ppk|kdbx)$/;
const SSH_KEY = /^id_(rsa|dsa|ecdsa|ed25519)(_sk)?([._-][^.]*)?$/;

/** Files that hold keys or passwords: never uploaded, whatever the ignore files say. Compared without case. */
export function isSecretFile(name: string): boolean {
  const n = name.toLowerCase();
  if (ENV_EXAMPLES.has(n)) return false;
  return SECRET_NAMES.has(n) || n.startsWith('.env.') || SECRET_ENDINGS.test(n) || SSH_KEY.test(n);
}

/** What liveme-mcp itself saves on this computer: the whole database, the visitor statistics. */
export function isLivemeExport(name: string): boolean {
  return /^liveme-(export|statistics)-.*\.(sql|csv)(\.gz|\.part)?$/i.test(name);
}

export function isJunkFile(name: string): boolean {
  return name === '.DS_Store' || name === 'Thumbs.db' || name.endsWith('.pyc') || name.endsWith('.log');
}
