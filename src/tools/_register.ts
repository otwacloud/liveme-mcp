import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { LivemeClient } from '../client/http';
import { registerAccountTools } from './account';
import { registerDeployTools } from './deploys';
import { registerAppTools } from './app';
import { registerEnvTools } from './env';
import { registerDatabaseTools } from './database';
import { registerMailTools } from './mail';
import { registerDomainTools } from './domain';
import { registerMoneyTools } from './money';

/** MCP tool annotations — clients use them to decide which calls need the person's approval. One table, every tool. */
const RO = { readOnlyHint: true, openWorldHint: false };
export const TOOL_ANNOTATIONS: Record<string, { readOnlyHint?: boolean; destructiveHint?: boolean; idempotentHint?: boolean; openWorldHint?: boolean }> = {
  liveme_status: RO, liveme_stats: RO, liveme_list_deploys: RO, liveme_deploy_log: RO, liveme_app_logs: RO, liveme_env_list: RO,
  liveme_database_info: RO, liveme_mailboxes_list: RO, liveme_domain_status: RO, liveme_diagnose: RO,
  liveme_check_site: { readOnlyHint: true, openWorldHint: true },
  liveme_wallet: RO, liveme_domain_orders: RO, liveme_dns_list: RO,
  liveme_domain_search: { readOnlyHint: true, openWorldHint: true }, liveme_domain_quote: { readOnlyHint: true, openWorldHint: true },
  liveme_domain_register: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true },
  liveme_domain_renew: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true },
  liveme_dns_set: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
  liveme_dns_delete: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
  liveme_deploy_folder: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
  liveme_deploy_files: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
  liveme_deploy_from_url: { readOnlyHint: false, destructiveHint: true, openWorldHint: true },
  liveme_rollback: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
  liveme_restart_app: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  liveme_env_set: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
  liveme_env_delete: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
  liveme_database_create: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  liveme_mailboxes_create: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  liveme_mailboxes_delete: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
  liveme_domain_attach: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
};

export function registerAllTools(serverIn: McpServer, client: LivemeClient): void {
  const server = Object.create(serverIn) as McpServer;
  server.registerTool = ((name: string, cfg: any, cb: any) =>
    serverIn.registerTool(name, { ...cfg, annotations: { title: cfg.title, ...TOOL_ANNOTATIONS[name], ...cfg.annotations } }, cb)) as McpServer['registerTool'];
  registerAccountTools(server, client);
  registerDeployTools(server, client);
  registerAppTools(server, client);
  registerEnvTools(server, client);
  registerDatabaseTools(server, client);
  registerMailTools(server, client);
  registerDomainTools(server, client);
  registerMoneyTools(server, client);
}
