import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { LivemeClient } from '../client/http';
import { confirmPublish, confirmRequired } from '../guards/confirm';
import { jsonResult, safeHandler } from './_helpers';
import { finish } from './deploys';

/** Deploy from GitHub: a connected repository + branch is deployed on every push (signed webhook). */
export function registerGitTools(server: McpServer, client: LivemeClient): void {
  server.registerTool(
    'liveme_git_status',
    {
      title: 'GitHub connection',
      description:
        'The GitHub repository and branch connected to the site (if any): whether every push deploys by itself, the webhook address ' +
        'and secret to add in the repository settings, and the last push with its result.',
      inputSchema: {},
    },
    safeHandler(async () => jsonResult(await client.request('/v1/git'))),
  );

  server.registerTool(
    'liveme_git_connect',
    {
      title: 'Connect a GitHub repository',
      description:
        'Connects the site to a GitHub repository and branch, so that every push to that branch is deployed by itself. Only a repository the user named. repository: ' +
        '"owner/name" or its github.com URL. A private repository needs token: a fine-grained GitHub token with read-only access to that ' +
        "repository's Contents (never ask for more). The result has the webhook address and secret: the user adds them in the repository → " +
        'Settings → Webhooks (content type application/json, just the push event) — or, if the GitHub CLI is installed, run: gh api ' +
        'repos/OWNER/NAME/hooks -f name=web -F active=true -f events[]=push -f config[url]=URL -f config[content_type]=json -f ' +
        'config[secret]=SECRET. Then deploy once with liveme_git_deploy.',
      inputSchema: {
        repository: z.string().min(3).max(200),
        branch: z.string().min(1).max(200).optional().describe('Default main.'),
        token: z.string().max(255).optional().describe('Only for a private repository; "" removes a stored token.'),
        autoDeploy: z.boolean().optional().describe('Default true: deploy on every push.'),
        ...confirmRequired,
      },
    },
    safeHandler(async ({ confirm: _yes, ...a }: { repository: string; branch?: string; token?: string; autoDeploy?: boolean; confirm: true }) =>
      jsonResult(await client.request('/v1/git', { method: 'PUT', body: a, idempotent: true, timeoutMs: 60_000 }))),
  );

  server.registerTool(
    'liveme_git_disconnect',
    {
      title: 'Disconnect GitHub',
      description: 'Stops deploying from GitHub. The live site stays as it is; the webhook in GitHub stops working (the user can delete it there).',
      inputSchema: { ...confirmRequired },
    },
    safeHandler(async () => jsonResult(await client.request('/v1/git', { method: 'DELETE' }))),
  );

  server.registerTool(
    'liveme_git_deploy',
    {
      title: 'Deploy from GitHub now',
      description:
        'Deploys the current tip of the connected branch now (e.g. the first time, or after a failed push) and waits until it is live, ' +
        'reporting each stage. preview: true builds it at a preview address instead.',
      inputSchema: { preview: z.boolean().optional(), wait: z.boolean().optional(), ...confirmPublish },
    },
    safeHandler(async ({ preview, wait }: { preview?: boolean; wait?: boolean; confirm: true }, extra) => {
      const started = await client.request<any>('/v1/git/deploy', { method: 'POST', body: { preview: preview === true }, idempotent: true, timeoutMs: 5 * 60_000 });
      return finish(client, started, wait !== false, extra);
    }),
  );
}
