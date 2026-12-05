import { z } from 'zod';
import { McpServer, ResourceTemplate } from '@modelcontextprotocol/sdk/server/mcp.js';
import { LivemeClient } from './client/http';
import { LivemeApiError } from './client/errors';
import { UNTRUSTED_NOTICE } from './tools/_helpers';

/** The prompts this package offers — names and arguments only. Their text comes from liveme
 *  (GET /v1/mcp/prompts/:name, apps/liveme-api/src/common/mcp-guide.ts) so the wording lives in one place; a test
 *  checks this table against that file. */
export const PROMPTS: Array<{ name: string; title: string; description: string; args: Array<{ name: string; description: string }> }> = [
  { name: 'publish', title: 'Publish this project', description: 'Put the project on liveme: deploy it, follow the build, fix what fails, and give back the live address.',
    args: [{ name: 'folder', description: 'The project folder on this computer (default: the current project).' }] },
  { name: 'site_down', title: 'Why is my site down?', description: 'Find out why the site is down, slow or showing errors, and say exactly what to change.',
    args: [{ name: 'symptom', description: 'What you see, e.g. "502 error", "blank page", "slow".' }] },
  { name: 'site_report', title: 'How is my site doing?', description: 'A short report on the site\'s traffic: visitors, where they come from, people vs bots, speed and the pages that fail — with what to look at.',
    args: [{ name: 'period', description: 'week, month (default), quarter or year.' }] },
  { name: 'connect_domain', title: 'Connect my domain', description: 'Put the site on its own domain — one you already own, or a new one paid from the wallet.',
    args: [{ name: 'domain', description: 'The domain, e.g. example.com (leave empty to search for a new one).' }] },
  { name: 'setup_email', title: 'Set up email', description: "Create a mailbox on the site's own domain and give back the settings for a mail app.",
    args: [{ name: 'address', description: 'The part before @, e.g. hello (default: ask).' }] },
];

type Guide = { slug: string; title: string; description: string; markdown?: string };

export function registerPromptsAndResources(server: McpServer, client: LivemeClient): void {
  for (const p of PROMPTS) {
    const argsSchema = Object.fromEntries(p.args.map((a) => [a.name, z.string().max(253).optional().describe(a.description)]));
    server.registerPrompt(p.name, { title: p.title, description: p.description, argsSchema }, (async (args: Record<string, string | undefined>) => {
      const query: Record<string, string> = { variant: 'package' };
      for (const a of p.args) if (typeof args?.[a.name] === 'string' && args[a.name]) query[a.name] = args[a.name] as string;
      const r = await client.request<{ text: string; description: string }>(`/v1/mcp/prompts/${p.name}`, { query });
      return { description: r.description, messages: [{ role: 'user' as const, content: { type: 'text' as const, text: r.text } }] };
    }) as any);
  }

  const text = (uri: URL, v: unknown, mimeType = 'application/json') =>
    ({ contents: [{ uri: uri.href, mimeType, text: typeof v === 'string' ? v : JSON.stringify(v, null, 2) }] });
  server.registerResource('site', 'liveme://site', { title: 'Site status', mimeType: 'application/json',
    description: 'The site: address, what is live, domain, and use against the free limits — the same as liveme_status.' },
    async (uri) => text(uri, await client.request('/v1/account')));
  server.registerResource('latest-deploy', 'liveme://deploys/latest', { title: 'Latest deploy and its log', mimeType: 'text/plain',
    description: 'The newest deploy: status, stage and the full build log.' },
    async (uri) => {
      const [d] = await client.request<Array<{ id: string }>>('/v1/deploys');
      if (!d) return text(uri, 'No deploys yet.', 'text/plain');
      return text(uri, `${UNTRUSTED_NOTICE}\n\n${JSON.stringify(await client.request(`/v1/deploys/${encodeURIComponent(d.id)}`), null, 2)}`, 'text/plain');
    });
  server.registerResource('dns', 'liveme://dns', { title: 'DNS records', mimeType: 'application/json',
    description: "The records of the site's own domain — the ones liveme manages and the custom ones." },
    async (uri) => {
      try { return text(uri, await client.request('/v1/domain/dns')); } catch (e) {
        if (e instanceof LivemeApiError && e.status === 404) return text(uri, 'No own domain is attached yet.', 'text/plain');
        throw e;
      }
    });
  server.registerResource('guide', new ResourceTemplate('liveme://guides/{slug}', {
    list: async () => ({ resources: (await client.request<Guide[]>('/v1/mcp/guides')).map((g) =>
      ({ uri: `liveme://guides/${g.slug}`, name: g.slug, title: g.title, description: g.description, mimeType: 'text/markdown' })) }),
  }), { title: 'liveme guides', description: 'How deploys work, what is included, domains and email, the database, fixing a failed deploy.', mimeType: 'text/markdown' },
    async (uri, vars) => {
      const g = await client.request<Guide>(`/v1/mcp/guides/${encodeURIComponent(String(vars.slug))}`);
      return text(uri, g.markdown ?? '', 'text/markdown');
    });
}
