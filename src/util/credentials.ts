import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { homedir } from 'os';
import { join } from 'path';

export interface StoredCredentials {
  apiKey: string;
  apiUrl?: string;
  createdAt?: string;
}

/** ~/.config/liveme/credentials.json (honours XDG_CONFIG_HOME). */
export function credentialsPath(): string {
  const base = process.env.XDG_CONFIG_HOME?.trim() || join(homedir(), '.config');
  return join(base, 'liveme', 'credentials.json');
}

export function readCredentials(): StoredCredentials | null {
  const p = credentialsPath();
  if (!existsSync(p)) return null;
  try {
    const data = JSON.parse(readFileSync(p, 'utf-8')) as StoredCredentials;
    return typeof data.apiKey === 'string' && data.apiKey ? data : null;
  } catch {
    return null;
  }
}

/** Writes the key with 0600 (directory 0700) — it is a password for the user's site. */
export function writeCredentials(creds: StoredCredentials): string {
  const p = credentialsPath();
  const dir = join(p, '..');
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  try { chmodSync(dir, 0o700); } catch { /* not fatal on exotic filesystems */ }
  writeFileSync(p, JSON.stringify(creds, null, 2) + '\n', { mode: 0o600 });
  chmodSync(p, 0o600);
  return p;
}
