import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { LivemeClient } from '../client/http';
import { ToolExtra, jsonResult, progressReporter, safeHandler, untrustedResult } from './_helpers';
import { newLogLines } from '../util/log-tail';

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

  server.registerTool(
    'liveme_app_logs_watch',
    {
      title: 'Watch the app output',
      description: 'Follows what the running Node or Python app writes, live, for a few seconds (default 30, at most 60) — e.g. while the user clicks through the site or repeats what failed. Reports progress while it watches and returns only the NEW lines.',
      inputSchema: { seconds: z.number().int().min(5).max(60).optional() },
    },
    safeHandler(async ({ seconds }: { seconds?: number }, extra?: ToolExtra) => {
      const secs = seconds ?? 30; const end = Date.now() + secs * 1000; const report = progressReporter(extra);
      const read = async () => ((await client.request<{ lines?: string[] }>('/v1/app/logs', { query: { lines: 300 } })).lines ?? []);
      let prev = await read(); const seen: string[] = []; let n = 0;
      while (Date.now() < end) {
        await new Promise((r) => setTimeout(r, 2000));
        const now = await read().catch(() => prev);
        const fresh = newLogLines(prev, now); prev = now; seen.push(...fresh);
        await report(++n, Math.ceil(secs / 2), `${seen.length} new line${seen.length === 1 ? '' : 's'} so far`);   // a count, never the log text
      }
      return untrustedResult({ seconds: secs, newLines: seen.slice(-500), count: seen.length, truncated: seen.length > 500 });
    }),
  );
}
