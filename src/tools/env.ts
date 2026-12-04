import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { LivemeClient } from '../client/http';
import { confirmRequired } from '../guards/confirm';
import { jsonResult, safeHandler } from './_helpers';
import { envKey } from './_schemas';

export function registerEnvTools(server: McpServer, client: LivemeClient): void {
  server.registerTool(
    'liveme_env_list',
    {
      title: 'List environment variables',
      description: "Lists the app's environment variables (secrets). Values are masked — liveme never shows them back.",
      inputSchema: {},
    },
    safeHandler(async () => jsonResult(await client.request('/v1/env'))),
  );

  server.registerTool(
    'liveme_env_set',
    {
      title: 'Set an environment variable',
      description:
        'Stores a secret or setting (e.g. OPENAI_API_KEY) for the app, encrypted, so it never has to be in the code. ' +
        'The app reads it from process.env / os.environ; restart the app or redeploy for it to take effect.',
      inputSchema: { key: envKey, value: z.string().max(32_768).describe('The value. Stored encrypted.') },
    },
    safeHandler(async ({ key, value }: { key: string; value: string }) =>
      jsonResult(await client.request('/v1/env', { method: 'PUT', body: { key, value }, idempotent: true })),
    ),
  );

  server.registerTool(
    'liveme_env_delete',
    {
      title: 'Delete an environment variable',
      description: 'Removes an environment variable from the app. Ask the user first — the app may stop working without it.',
      inputSchema: { key: envKey, ...confirmRequired },
    },
    safeHandler(async ({ key }: { key: string; confirm: true }) =>
      jsonResult(await client.request(`/v1/env/${encodeURIComponent(key)}`, { method: 'DELETE' })),
    ),
  );
}
