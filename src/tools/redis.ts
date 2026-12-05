import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { LivemeClient } from '../client/http';
import { confirmRequired } from '../guards/confirm';
import { jsonResult, safeHandler } from './_helpers';

// Redis (1.4) — the site's own Valkey (Redis-compatible) on liveme, the same tools as the hosted server, over REST.
export function registerRedisTools(server: McpServer, client: LivemeClient): void {
  server.registerTool(
    'liveme_redis_info',
    {
      title: 'Redis',
      description:
        "The site's own Redis (Valkey, Redis-compatible): whether the plan includes it, and when it exists its host, port, size limit, memory used, " +
        'keys, clients, and whether REDIS_URL is set for the app. Only the site\'s own app can reach it. The password is shown only when it is created or reset.',
      inputSchema: {},
    },
    safeHandler(async () => jsonResult(await client.request('/v1/redis'))),
  );
  server.registerTool(
    'liveme_redis_create',
    {
      title: 'Create the Redis',
      description:
        "Create the site's own Redis (Valkey 9, Redis-compatible; part of the paid plan). It sets REDIS_URL for the app (redis://default:password@host:port/0) " +
        'and returns the password ONCE. When memory is full, writes are refused rather than data dropped, so it is safe for queues and sessions; data is ' +
        'saved to disk every second. Restart the app (or deploy) afterwards so it reads REDIS_URL. In the code, always connect with REDIS_URL — never localhost.',
      inputSchema: {},
    },
    safeHandler(async () => jsonResult(await client.request('/v1/redis', { method: 'POST', idempotent: true }))),
  );
  server.registerTool(
    'liveme_redis_reset_password',
    {
      title: 'New Redis password',
      description: "Give the site's Redis a new password (e.g. after it leaked). Returns it ONCE and updates REDIS_URL when the app has it; the app must restart to reconnect. Data is kept.",
      inputSchema: { ...confirmRequired },
    },
    safeHandler(async () => jsonResult(await client.request('/v1/redis/reset-password', { method: 'POST' }))),
  );
  server.registerTool(
    'liveme_redis_delete',
    {
      title: 'Delete the Redis',
      description: "Delete the site's Redis and ALL its data, and remove REDIS_URL from the app. Only when the person asked for it.",
      inputSchema: { ...confirmRequired },
    },
    safeHandler(async () => jsonResult(await client.request('/v1/redis', { method: 'DELETE' }))),
  );
}
