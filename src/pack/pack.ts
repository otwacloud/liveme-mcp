import { existsSync, lstatSync, readdirSync, readFileSync, realpathSync, statSync } from 'fs';
import { join, posix, relative, sep } from 'path';
import { gzipSync } from 'zlib';
import { TarWriter } from './tar';
import { ALWAYS_SKIP_DIRS, ALWAYS_SKIP_SUBPATHS, IgnoreRule, isIgnored, isJunkFile, isSecretFile, parseIgnore } from './ignore';

export const MAX_UPLOAD_BYTES = 200 * 1024 * 1024;
export const MAX_FILES = 20_000;

export class PackError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PackError';
  }
}

export interface PackOptions {
  maxBytes?: number;
  maxFiles?: number;
}

export interface PackResult {
  archive: Buffer;
  files: number;
  /** Uncompressed bytes of the files included. */
  bytes: number;
  /** Secret-looking files that were left out (e.g. .env) — set them with the env tools instead. */
  skippedSecrets: string[];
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
    if (existsSync(p)) {
      try { rules.push(...parseIgnore(readFileSync(p, 'utf-8'), relDir)); } catch { /* unreadable ignore file: ignore it */ }
    }
  }
  return rules;
}

/**
 * Pack a project folder into a .tar.gz in memory. Honours .gitignore / .livemeignore (nested .gitignore too),
 * always skips dependencies, VCS data, caches and secret files, never follows a symlink, and keeps only links
 * that stay inside the folder. Refuses more than `maxFiles` files or `maxBytes` bytes.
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

  const tar = new TarWriter();
  const result = { files: 0, bytes: 0, skippedSecrets: [] as string[], skippedLinks: [] as string[], ignored: 0 };

  const walk = (absDir: string, relDir: string, inherited: IgnoreRule[]): void => {
    const rules = inherited.concat(readRules(absDir, relDir));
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
        if (isIgnored(rules, rel, false)) { result.ignored++; continue; }
        const linkname = posix.relative(posix.dirname(rel) === '.' ? '' : posix.dirname(rel), toPosix(relative(root, target))) || '.';
        tar.addSymlink(rel, linkname, st.mtimeMs / 1000);
        continue;
      }
      if (st.isDirectory()) {
        if (ALWAYS_SKIP_DIRS.has(name) || ALWAYS_SKIP_SUBPATHS.some((s) => rel === s || rel.endsWith('/' + s))) { result.ignored++; continue; }
        if (isIgnored(rules, rel, true)) { result.ignored++; continue; }
        tar.addDir(rel, st.mtimeMs / 1000);
        walk(abs, rel, rules);
        continue;
      }
      if (!st.isFile()) continue; // sockets, devices, fifos: never shipped
      if (isSecretFile(name)) { result.skippedSecrets.push(rel); continue; }
      if (isJunkFile(name)) { result.ignored++; continue; }
      if (isIgnored(rules, rel, false)) { result.ignored++; continue; }
      result.files++;
      result.bytes += st.size;
      if (result.files > maxFiles) {
        throw new PackError(`The folder has more than ${maxFiles.toLocaleString('en')} files to upload. Add the generated folders to .livemeignore and try again.`);
      }
      if (result.bytes > maxBytes) {
        throw new PackError(`The folder is larger than ${Math.round(maxBytes / 1024 / 1024)} MB. Add large or generated files to .livemeignore and try again.`);
      }
      const mode = st.mode & 0o111 ? 0o755 : 0o644;
      tar.addFile(rel, readFileSync(abs), mode, st.mtimeMs / 1000);
    }
  };

  walk(root, '', []);
  if (result.files === 0) throw new PackError('There is nothing to deploy in this folder (every file was ignored or it is empty).');
  const archive = gzipSync(tar.finish(), { level: 6 });
  if (archive.length > maxBytes) throw new PackError(`The packed project is larger than ${Math.round(maxBytes / 1024 / 1024)} MB.`);
  return { archive, ...result };
}

