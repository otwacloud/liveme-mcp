import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { LivemeClient } from '../client/http';
import { jsonResult, safeHandler, untrustedResult } from './_helpers';

export function registerAppTools(server: McpServer, client: LivemeClient): void {
  server.registerTool(
    'liveme_app_logs',
    {
      title: 'Read the app log',
      description: "Returns the newest lines of the running app's output (stdout/stderr of a Node or Python app) — use it to find why the app errors.",
      inputSchema: { lines: z.number().int().min(10).max(1000).optional().describe('How many lines (default 200).') },
    },
    safeHandler(async ({ lines }: { lines?: number }) => untrustedResult(await client.request('/v1/app/logs', { query: { lines: lines ?? 200 } }))),
  );

  server.registerTool(
    'liveme_restart_app',
    {
      title: 'Restart the app',
      description: 'Restarts the Node or Python app (e.g. after changing an environment variable). Static and PHP sites need no restart.',
      inputSchema: {},
    },
    safeHandler(async () => jsonResult(await client.request('/v1/app/restart', { method: 'POST', idempotent: true }))),
  );
}
