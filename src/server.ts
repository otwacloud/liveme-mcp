import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { LivemeClient } from './client/http';
import { registerAllTools } from './tools/_register';
import { packageInfo } from './util/version';
import type { LivemeEnv } from './util/env';

export function createServer(env: LivemeEnv): McpServer {
  const pkg = packageInfo();
  const server = new McpServer(
    { name: 'liveme', version: pkg.version },
    {
      instructions:
        "liveme.cloud hosts the user's project for free. To publish a project from this computer use " +
        'liveme_deploy_folder with the project folder; it returns the live URL. Put secrets (API keys) in ' +
        'liveme_env_set, never in the code. If a deploy fails, read the log it returns and fix the project.',
    },
  );
  registerAllTools(server, new LivemeClient({ apiKey: env.apiKey, apiBase: env.apiBase }));
  return server;
}
