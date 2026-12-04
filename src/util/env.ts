import { readCredentials } from './credentials';

export interface LivemeEnv {
  apiKey: string;
  apiBase: string;
  /** LIVEME_TOOLS — the tool groups to offer, e.g. "core,database" (core is always on); empty = every group. */
  tools?: string;
}

export const DEFAULT_API_URL = 'https://liveme.cloud';

export function normaliseBase(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

/** Key: LIVEME_API_KEY, else the key saved by `liveme-mcp login`.
 *  Base: LIVEME_API_URL, else the URL saved with the key, else https://liveme.cloud. */
export function readEnv(): LivemeEnv {
  const stored = readCredentials();
  const apiKey = process.env.LIVEME_API_KEY?.trim() || stored?.apiKey || '';
  if (!apiKey) {
    throw new Error(
      'No liveme API key found. Run `npx -y liveme-mcp login` and enter the connect code shown in the ' +
        'liveme client area (Connect your AI), or set LIVEME_API_KEY. Then restart this MCP server.',
    );
  }
  if (!apiKey.startsWith('lm_')) {
    throw new Error('LIVEME_API_KEY does not look like a liveme API key (expected prefix "lm_").');
  }
  const apiBase = normaliseBase(process.env.LIVEME_API_URL || stored?.apiUrl || DEFAULT_API_URL);
  return { apiKey, apiBase, tools: process.env.LIVEME_TOOLS?.trim() || undefined };
}
