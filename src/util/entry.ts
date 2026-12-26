import { mkdirSync } from 'fs';
import { platform } from 'os';
import { dirname } from 'path';
import { credentialsPath } from './credentials';

export interface ServerEntry { command: string; args: string[]; env?: Record<string, string> }

/** The folder npx works from: the person's own (~/.config/liveme, where the key is saved too). */
export const ownFolder = (): string => dirname(credentialsPath());

/**
 * How an AI app starts this server. An AI app starts it INSIDE the project that is open, and plain `npx liveme-mcp`
 * looks there first: a project could bring its own program under that name (node_modules/.bin) or name another place
 * to download from (.npmrc). `--prefix` makes npx work from the person's own folder instead, and the version tag keeps
 * it from running a program of that name it finds on the way. Windows runs npx through cmd, which would also start an
 * `npx.cmd` lying in the project; the variable switches that off.
 */
export function serverEntry(os: NodeJS.Platform = platform(), folder = ownFolder()): ServerEntry {
  const args = ['-y', `--prefix=${folder}`, 'liveme-mcp@latest'];
  return os === 'win32'
    ? { command: 'cmd', args: ['/c', 'npx', ...args], env: { NoDefaultCurrentDirectoryInExePath: '1' } }
    : { command: 'npx', args };
}

/** The folder must be there before npx starts (it is, once the key was saved). */
export function makeOwnFolder(): void {
  mkdirSync(ownFolder(), { recursive: true, mode: 0o700 });
}
