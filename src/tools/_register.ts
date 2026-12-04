import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { LivemeClient, toolContext, warningsContext } from '../client/http';
import { registerAccountTools } from './account';
import { registerDeployTools } from './deploys';
import { registerAppTools } from './app';
import { registerEnvTools } from './env';
import { registerDatabaseTools } from './database';
import { registerMailTools } from './mail';
import { registerDomainTools } from './domain';
import { registerMoneyTools } from './money';
import { registerTicketTools } from './tickets';
import { registerGitTools } from './git';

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
  liveme_preview: RO,
  liveme_database_schema: RO, liveme_database_query: RO,
  liveme_database_import: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
  liveme_promote_preview: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
  liveme_discard_preview: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  // the export writes a NEW local file (never overwrites) and changes nothing at liveme
  liveme_database_export: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  liveme_mailboxes_password: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
  liveme_mailboxes_forward: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: true },
  liveme_git_status: RO,
  liveme_git_connect: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: true },
  liveme_git_disconnect: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  liveme_git_deploy: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true },
  liveme_tickets_list: RO, liveme_ticket_get: RO,
  liveme_ticket_open: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
  liveme_ticket_reply: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
  liveme_ticket_close: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
};

/** Heads the limit-warnings block (liveme's own text). Same wording as the hosted server. */
export const LIMITS_NOTICE = 'liveme account limits — tell the person about these:';

const usd = (c: number) => `$${(c / 100).toFixed(2)}`;
/** Money and deletion: the PERSON is asked in their AI app (MCP elicitation) when it supports that. The question is
 *  built from the call's own arguments; declined → the tool fails without calling liveme. Apps without elicitation
 *  keep the existing rule (the model must pass confirm: true after asking). */
export const ASK_PERSON: Record<string, (a: any) => string> = {
  liveme_domain_register: (a) => `Register ${a.domain} for ${a.years} year${a.years > 1 ? 's' : ''} and pay ${usd(a.expectedTotalCents)} from your liveme wallet? This cannot be undone.`,
  liveme_domain_renew: (a) => `Renew your domain for ${a.years} more year${a.years > 1 ? 's' : ''} and pay ${usd(a.expectedTotalCents)} from your liveme wallet?`,
  liveme_rollback: (a) => `Make deploy ${a.id} live again on your liveme site? The current version is replaced.`,
  liveme_database_import: (a) => `Run this SQL import${a.path ? ` (${String(a.path).split(/[\\/]/).pop()})` : ''} on your liveme database? It can change or delete data.`,
  liveme_promote_preview: (a) => `Make the preview ${a.id} your live site? The current live version is replaced (it can be restored later).`,
  liveme_env_delete: (a) => `Delete the environment variable ${a.key} from your liveme app?`,
  liveme_mailboxes_delete: (a) => `Delete mailbox #${a.id} and all its mail? This cannot be undone.`,
  liveme_dns_delete: (a) => `Delete the ${a.type} record ${a.name} from your domain's DNS?`,
  liveme_mailboxes_forward: (a) => (a.to?.length ? `Forward the mail of mailbox #${a.id} to ${a.to.join(', ')}${a.keepCopy === false ? ' without keeping a copy' : ''}?` : `Switch off forwarding for mailbox #${a.id}?`),
};

export function registerAllTools(serverIn: McpServer, client: LivemeClient): void {
  const server = Object.create(serverIn) as McpServer;
  server.registerTool = ((name: string, cfg: any, cb: any) => {
    const ask = ASK_PERSON[name];
    const handler = !ask ? cb : async (args: any, extra: any) => {
      if (serverIn.server.getClientCapabilities()?.elicitation) {
        const message = ask(args);
        const r = await serverIn.server.elicitInput({ message, requestedSchema: { type: 'object', properties: {
          confirm: { type: 'boolean', title: 'Confirm', description: message } }, required: ['confirm'] } }).catch(() => null);
        if (!(r?.action === 'accept' && (r.content as any)?.confirm === true)) {
          return { isError: true, content: [{ type: 'text', text: 'Declined by the person — nothing was changed.' }] };
        }
      }
      return cb(args, extra);
    };
    const labelled = (...a: any[]) => {
      const bag = new Set<string>();
      return toolContext.run(name, () => warningsContext.run(bag, async () => {
        const r = await handler(...a);
        // liveme's limit warnings for this account (disk, bandwidth, a full mailbox…) ride along, after the result
        if (bag.size && Array.isArray(r?.content)) r.content.push({ type: 'text', text: `${LIMITS_NOTICE}\n- ${[...bag].join('\n- ')}` });
        return r;
      }));
    };
    return serverIn.registerTool(name, { ...cfg, annotations: { title: cfg.title, ...TOOL_ANNOTATIONS[name], ...cfg.annotations } }, labelled as any);
  }) as McpServer['registerTool'];
  registerAccountTools(server, client);
  registerDeployTools(server, client);
  registerAppTools(server, client);
  registerEnvTools(server, client);
  registerDatabaseTools(server, client);
  registerMailTools(server, client);
  registerDomainTools(server, client);
  registerMoneyTools(server, client);
  registerTicketTools(server, client);
  registerGitTools(server, client);
}
