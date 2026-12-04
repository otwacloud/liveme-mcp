import { hostname, platform } from 'os';
import { createInterface } from 'readline/promises';
import { LivemeClient } from './client/http';
import { credentialsPath, readCredentials, writeCredentials } from './util/credentials';
import { DEFAULT_API_URL, normaliseBase, readEnv } from './util/env';
import { packageInfo } from './util/version';

/** The client area shows codes as LM-XXXX-XXXX (no 0/O/1/I). Typed with or without the dashes, any case. */
export const CODE_RE = /^LM-[A-Z2-9]{4}-[A-Z2-9]{4}$/;

export function normaliseCode(raw: string): string {
  const s = raw.replace(/[\s-]/g, '').toUpperCase().replace(/^LM/, '');
  return s.length === 8 ? `LM-${s.slice(0, 4)}-${s.slice(4)}` : s;
}

/** `liveme-mcp login [--code ABC123] [--url https://liveme.cloud]` — trade a connect code for an API key. */
export async function login(args: string[]): Promise<number> {
  const flag = (name: string) => {
    const i = args.indexOf(name);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const base = normaliseBase(flag('--url') || process.env.LIVEME_API_URL || readCredentials()?.apiUrl || DEFAULT_API_URL);
  let code = flag('--code');
  if (!code) {
    process.stdout.write('Open the liveme client area → Connect your AI, and type the code shown there (LM-XXXX-XXXX).\n');
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    code = await rl.question('Connect code: ');
    rl.close();
  }
  code = normaliseCode(code || '');
  if (!CODE_RE.test(code)) {
    process.stderr.write('That is not a connect code (it looks like LM-XXXX-XXXX). Get a new one in the client area.\n');
    return 1;
  }
  const pkg = packageInfo();
  const client = `${pkg.name}/${pkg.version} (${hostname()}; ${platform()})`;
  let res: Response;
  try {
    res = await fetch(`${base}/api/connect/exchange`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'User-Agent': `${pkg.name}/${pkg.version}` },
      body: JSON.stringify({ code, client }),
    });
  } catch (err: unknown) {
    process.stderr.write(`Could not reach liveme at ${base}: ${err instanceof Error ? err.message : String(err)}\n`);
    return 1;
  }
  const body = (await res.json().catch(() => ({}))) as { apiKey?: string; message?: string };
  if (!res.ok || !body.apiKey) {
    process.stderr.write(
      res.status === 400 || res.status === 404 || res.status === 410
        ? 'That code is wrong or has expired (codes last 10 minutes and work once). Get a new one in the client area.\n'
        : `liveme refused the code (${res.status})${body.message ? `: ${body.message}` : ''}.\n`,
    );
    return 1;
  }
  const path = writeCredentials({ apiKey: body.apiKey, apiUrl: base === DEFAULT_API_URL ? undefined : base, createdAt: new Date().toISOString() });
  process.stdout.write(`Connected. The key is saved in ${path} (only you can read it).\nRestart your AI tool so it picks up liveme.\n`);
  return 0;
}

/** `liveme-mcp whoami` — which site this computer is connected to. */
export async function whoami(): Promise<number> {
  let env;
  try {
    env = readEnv();
  } catch (err: unknown) {
    process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
    return 1;
  }
  try {
    const account = await new LivemeClient(env).request<{ id?: number; subdomain?: string; url?: string; status?: string; domain?: { name?: string } | null }>('/v1/account');
    const source = process.env.LIVEME_API_KEY ? 'LIVEME_API_KEY' : credentialsPath();
    process.stdout.write(
      `Site: ${account.url ?? account.subdomain ?? '(not set up yet — finish onboarding in the client area)'}\n` +
        (account.domain?.name ? `Domain: ${account.domain.name}\n` : '') +
        `Status: ${account.status ?? 'unknown'}\nKey from: ${source}\nAPI: ${env.apiBase}\n`,
    );
    return 0;
  } catch (err: unknown) {
    process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
    return 1;
  }
}
