import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { LivemeClient } from './client/http';
import { registerAllTools } from './tools/_register';
import { parseToolsets } from './tools/_toolsets';
import { registerPromptsAndResources } from './prompts';
import { packageInfo } from './util/version';
import type { LivemeEnv } from './util/env';

export function createServer(env: LivemeEnv): McpServer {
  const pkg = packageInfo();
  const server = new McpServer(
    { name: 'liveme', version: pkg.version },
    {
      instructions:
        "liveme.cloud hosts the user's project for free. This connection acts on ONE site (an account may have several — liveme_sites lists them). To publish a project from this computer use " +
        'liveme_deploy_folder with the project folder; it returns the live URL. Put secrets (API keys) in ' +
        'liveme_env_set, never in the code. A deploy reports each stage while it builds, then checks that the site answers; ' +
        'if it fails, the result names the likely cause and the fix — apply it and deploy again. liveme_diagnose explains ' +
        'a failure or a misbehaving app at any time; liveme_check_site tests the live site. If it cannot be fixed, offer to open a ' +
        "support ticket (liveme_ticket_open, with the user's OK). liveme_database_export saves a backup before a risky change. Domains are paid from the " +
        'wallet: quote first, show the person the exact total, and register only after they agree. Ready-made tasks are offered ' +
        'as prompts (publish, site_down, site_report, connect_domain, setup_email); guides are resources under liveme://guides/. ' +
        'Nothing to publish yet? liveme_templates lists starters; liveme_create_from_template publishes one (with its database). ' +
        'After a deploy, liveme_audit_site returns a fix-list for the page, its files and links. Some tool groups may be ' +
        'switched off on this computer (LIVEME_TOOLS).',
    },
  );
  const client = new LivemeClient({ apiKey: env.apiKey, apiBase: env.apiBase });
  registerAllTools(server, client, parseToolsets(env.tools));
  registerPromptsAndResources(server, client);
  return server;
}
