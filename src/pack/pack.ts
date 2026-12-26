import { existsSync, lstatSync, readdirSync, readFileSync, realpathSync, statSync } from 'fs';
import { homedir } from 'os';
import { basename, dirname, join, posix, relative, sep } from 'path';
import { gzipSync } from 'zlib';
import { TarWriter } from './tar';
import { ALWAYS_SKIP_DIRS, ALWAYS_SKIP_SUBPATHS, IgnoreRule, isIgnored, isJunkFile, isLivemeExport, isSecretFile, parseIgnore, PRIVATE_DIRS, rulesFromAbove } from './ignore';

export const MAX_UPLOAD_BYTES = 200 * 1024 * 1024;
export const MAX_FILES = 20_000;
/** The first line of every database export liveme writes. */
const EXPORT_HEADER = '-- liveme.dev database export';

export class PackError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PackError';
  }
}

export interface PackOptions {
  maxBytes?: number;
  maxFiles?: number;
  /** The key this server works with: a file that contains it stays on the computer, whatever its name. */
  apiKey?: string;
}

export interface PackResult {
  archive: Buffer;
  files: number;
  /** Uncompressed bytes of the files included. */
  bytes: number;
  /** Files with keys or passwords that were left out (e.g. .env) — set the values with the env tools instead. */
  skippedSecrets: string[];
  /** Database and statistics exports that liveme-mcp saved in the folder — they hold the data of the site's users. */
  skippedExports: string[];
  /** Links pointing outside the folder (or broken) — never followed, never shipped. */
  skippedLinks: string[];
  ignored: number;
}

function toPosix(p: string): string {
  return p.split(sep).join('/');
}

function readRules(absDir: string, relDir: string): IgnoreRule[] {
  const rules: IgnoreRule[] = [];
  for (const f of ['.gitignore', '.livemeignore']) {
    const p = join(absDir, f);
    try {
      if (statSync(p).isFile()) rules.push(...parseIgnore(readFileSync(p, 'utf-8'), relDir));
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') continue;
      // without its rules, files the project keeps private would be uploaded
      throw new PackError(`${p} cannot be read (${(e as NodeJS.ErrnoException).code ?? 'error'}). It says which files must stay on this computer, so nothing was uploaded.`);
    }
  }
  return rules;
}

/** Where the folder sits in its git repository, and the ignore rules of the folders above it — as git applies them. */
function repositoryAbove(root: string): { prefix: string; rules: IgnoreRule[] } {
  let top = root;
  while (!existsSync(join(top, '.git'))) {
    const up = dirname(top);
    if (up === top) return { prefix: '', rules: [] };        // not in a repository
    top = up;
  }
  const prefix = toPosix(relative(top, root));
  if (!prefix) return { prefix: '', rules: [] };
  const rules: IgnoreRule[] = [];
  const parts = prefix.split('/');
  for (let i = 0; i < parts.length; i++) rules.push(...readRules(join(top, ...parts.slice(0, i)), parts.slice(0, i).join('/')));
  return { prefix, rules: rulesFromAbove(rules, prefix) };
}

/** The home folder, or a folder that contains it, is never a project: it holds everything the person has. */
function isHomeOrAbove(root: string): boolean {
  let home: string;
  try { home = realpathSync(homedir()); } catch { return false; }
  return root === home || home.startsWith(root.endsWith(sep) ? root : root + sep);
}

/**
 * Pack a project folder into a .tar.gz in memory. Honours .gitignore / .livemeignore (nested ones, and those of the
 * folders above it in the same git repository), always skips dependencies, VCS data, caches, files with keys and
 * liveme's own exports, never follows a symlink, and keeps only links that stay inside the folder. Refuses the home
 * folder, more than `maxFiles` files or `maxBytes` bytes.
 */
export function packFolder(folder: string, opts: PackOptions = {}): PackResult {
  const maxBytes = opts.maxBytes ?? MAX_UPLOAD_BYTES;
  const maxFiles = opts.maxFiles ?? MAX_FILES;
  let root: string;
  try {
    root = realpathSync(folder);
  } catch {
    throw new PackError(`The folder ${folder} does not exist.`);
  }
  if (!statSync(root).isDirectory()) throw new PackError(`${folder} is not a folder.`);
  if (isHomeOrAbove(root)) throw new PackError(`${root} is the home folder of this computer's user (or contains it), not a project. Give the folder of the project.`);
  if (PRIVATE_DIRS.has(basename(root))) throw new PackError(`${root} holds the settings and keys of a program on this computer, not a project. Give the folder of the project.`);

  const tar = new TarWriter();
  const result = { files: 0, bytes: 0, skippedSecrets: [] as string[], skippedExports: [] as string[], skippedLinks: [] as string[], ignored: 0 };
  const above = repositoryAbove(root);
  const inRepo = (rel: string) => (above.prefix && rel ? `${above.prefix}/${rel}` : above.prefix || rel);   // rules are matched on the path in the repository

  const walk = (absDir: string, relDir: string, inherited: IgnoreRule[]): void => {
    const rules = inherited.concat(readRules(absDir, inRepo(relDir)));
    let names: string[];
    try {
      names = readdirSync(absDir).sort();
    } catch {
      return;
    }
    for (const name of names) {
      const abs = join(absDir, name);
      const rel = relDir ? `${relDir}/${name}` : name;
      let st;
      try { st = lstatSync(abs); } catch { continue; }

      if (st.isSymbolicLink()) {
        let target: string;
        try { target = realpathSync(abs); } catch { result.skippedLinks.push(rel); continue; }
        if (target !== root && !target.startsWith(root + sep)) { result.skippedLinks.push(rel); continue; }
        if (isIgnored(rules, inRepo(rel), false)) { result.ignored++; continue; }
        const linkname = posix.relative(posix.dirname(rel) === '.' ? '' : posix.dirname(rel), toPosix(relative(root, target))) || '.';
        tar.addSymlink(rel, linkname, st.mtimeMs / 1000);
        continue;
      }
      if (st.isDirectory()) {
        if (ALWAYS_SKIP_DIRS.has(name) || ALWAYS_SKIP_SUBPATHS.some((s) => rel === s || rel.endsWith('/' + s))) { result.ignored++; continue; }
        if (isIgnored(rules, inRepo(rel), true)) { result.ignored++; continue; }
        tar.addDir(rel, st.mtimeMs / 1000);
        walk(abs, rel, rules);
        continue;
      }
      if (!st.isFile()) continue; // sockets, devices, fifos: never shipped
      if (isSecretFile(name)) { result.skippedSecrets.push(rel); continue; }
      if (isLivemeExport(name)) { result.skippedExports.push(rel); continue; }
      if (isJunkFile(name)) { result.ignored++; continue; }
      if (isIgnored(rules, inRepo(rel), false)) { result.ignored++; continue; }
      if (result.files + 1 > maxFiles) {
        throw new PackError(`The folder has more than ${maxFiles.toLocaleString('en')} files to upload. Add the generated folders to .livemeignore and try again.`);
      }
      if (result.bytes + st.size > maxBytes) {
        throw new PackError(`The folder is larger than ${Math.round(maxBytes / 1024 / 1024)} MB. Add large or generated files to .livemeignore and try again.`);
      }
      const mode = st.mode & 0o111 ? 0o755 : 0o644;
      const data = readFileSync(abs);
      // by content, whatever the name: the liveme key itself, and a database export saved under another name
      if (opts.apiKey && data.includes(opts.apiKey)) { result.skippedSecrets.push(rel); continue; }
      if (/\.sql$/i.test(name) && data.subarray(0, 64).includes(EXPORT_HEADER)) { result.skippedExports.push(rel); continue; }
      result.files++;
      result.bytes += st.size;
      tar.addFile(rel, data, mode, st.mtimeMs / 1000);
    }
  };

  walk(root, '', above.rules);
  if (result.files === 0) throw new PackError('There is nothing to deploy in this folder (every file was ignored or it is empty).');
  const archive = gzipSync(tar.finish(), { level: 6 });
  if (archive.length > maxBytes) throw new PackError(`The packed project is larger than ${Math.round(maxBytes / 1024 / 1024)} MB.`);
  return { archive, ...result };
}

