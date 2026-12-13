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
    if (line.startsWith('**/')) {
      // `**/x` matches x at any depth — same as an unanchored pattern
      rules.push({ base, negate, dirOnly, anchored: false, regex: new RegExp('^' + globToRegex(line.slice(3)) + '$') });
      continue;
    }
    const body = globToRegex(line);
    // a pattern also matches everything below a matched directory (`build` → `build/x`)
    rules.push({ base, negate, dirOnly, anchored, regex: new RegExp('^' + body + '$') });
  }
  return rules;
}

/**
 * Decide whether `relPath` (POSIX, relative to the project root) is ignored. Directories that are ignored are
 * never descended into by the walker, so a file inside an ignored directory is not re-checked here.
 */
export function isIgnored(rules: IgnoreRule[], relPath: string, isDir: boolean): boolean {
  let ignored = false;
  for (const r of rules) {
    if (r.base && !(relPath === r.base || relPath.startsWith(r.base + '/'))) continue;
    if (r.dirOnly && !isDir) continue;
    const local = r.base ? relPath.slice(r.base.length + 1) : relPath;
    if (!local) continue;
    const subject = r.anchored ? local : local.split('/').pop() || local;
    if (r.regex.test(subject)) ignored = !r.negate;
  }
  return ignored;
}

/** Always skipped, whatever the project's ignore files say: dependencies, VCS data, secrets, caches. */
export const ALWAYS_SKIP_DIRS = new Set([
  'node_modules', '.git', '.hg', '.svn', '.venv', 'venv', '__pycache__', '.pytest_cache', '.mypy_cache',
  '.ruff_cache', '.cache', '.parcel-cache', '.turbo', '.vercel', '.netlify', '.idea', '.vscode', '.bundle',
]);

/** Paths (relative) skipped as directories wherever they appear under a project — build caches. */
// (Rust's target/debug + target/release and Bundler's vendor/bundle are rebuilt on deploy — and can be gigabytes)
export const ALWAYS_SKIP_SUBPATHS = ['.next/cache', '.nuxt/cache', '.svelte-kit/output/.cache', 'target/debug', 'target/release', 'vendor/bundle'];

export function isSecretFile(name: string): boolean {
  return name === '.env' || (name.startsWith('.env.') && name !== '.env.example' && name !== '.env.sample')
    || name === '.npmrc' || name === '.pypirc' || name === 'id_rsa' || name === 'id_ed25519'
    || name.endsWith('.pem') || name.endsWith('.key');
}

export function isJunkFile(name: string): boolean {
  return name === '.DS_Store' || name === 'Thumbs.db' || name.endsWith('.pyc') || name.endsWith('.log');
}
