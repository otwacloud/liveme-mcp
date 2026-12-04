import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { LivemeClient } from '../client/http';
import { jsonResult, safeHandler, untrustedResult } from './_helpers';

export function registerAccountTools(server: McpServer, client: LivemeClient): void {
  server.registerTool(
    'liveme_status',
    {
      title: 'Site status',
      description:
        "Shows the liveme site this connection acts on: its URL, what is live (static/Node/Python/PHP), the domain, and how much of " +
        "the plan's limits is used (Free: 1 GB disk, 10 TB bandwidth a month, 3 mailboxes, 1 site; Plus: 5× that, shared by up to 5 sites). " +
        "liveme_sites lists the user's other sites.",
      inputSchema: {},
    },
    safeHandler(async () => jsonResult(await client.request('/v1/account'))),
  );

  server.registerTool(
    'liveme_sites',
    {
      title: 'Your sites',
      description:
        "Lists all of the user's liveme sites (liveme Plus allows up to 5, sharing one pool of disk, bandwidth and mailboxes): address, " +
        'domain, what runs, live or offline. `current` is the ONE site this connection acts on — every other tool works on that site only. ' +
        'To work on another site, the user selects it in the client area (Sites) and connects again, or makes an API key there.',
      inputSchema: {},
    },
    safeHandler(async () => {
      const v = await client.request<{ plan: string; sites: Array<{ current: boolean; domain: string | null; address: string }> }>('/v1/sites');
      const cur = v.sites.find((x) => x.current);
      return jsonResult({ ...v, note: cur ? `This connection acts on ${cur.domain ?? cur.address} only.${v.sites.length > 1 ? ' To work on another site, select it in the client area (Sites) and connect again there.' : ''}${v.plan === 'free' ? ' More sites come with liveme Plus.' : ''}` : 'No site yet.' });
    }),
  );

  server.registerTool(
    'liveme_stats',
    {
      title: 'Traffic stats',
      description: 'Shows visitors, requests, bandwidth, response codes, top pages and top referrers of the site for the chosen period.',
      inputSchema: { range: z.enum(['24h', '7d', '30d']).optional().describe('Default 7d.') },
    },
    safeHandler(async ({ range }: { range?: '24h' | '7d' | '30d' }) => untrustedResult(await client.request('/v1/stats', { query: { range: range || '7d' } }))),
  );
}
