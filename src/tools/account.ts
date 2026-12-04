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
        "Shows the user's liveme site: its URL, what is live (static/Node/Python/PHP), the domain, and how much of the free " +
        'limits is used (1 GB disk, 10 TB bandwidth a month, 1 database, 3 mailboxes, 1 app).',
      inputSchema: {},
    },
    safeHandler(async () => jsonResult(await client.request('/v1/account'))),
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
