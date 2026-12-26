import { realpathSync } from 'fs';
import { resolve } from 'path';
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
import { registerBuildTools } from './build';
import { registerStatsTools } from './stats';
import { registerRedisTools } from './redis';
import { registerHostingTools } from './hosting';
import { OUTPUT_SCHEMAS } from './_output';
import { TOOL_GROUPS, toolOffered, type ToolGroup } from './_toolsets';

/** MCP tool annotations — clients use them to decide which calls need the person's approval. One table, every tool. */
const RO = { readOnlyHint: true, openWorldHint: false };
export const TOOL_ANNOTATIONS: Record<string, { readOnlyHint?: boolean; destructiveHint?: boolean; idempotentHint?: boolean; openWorldHint?: boolean }> = {
  liveme_status: RO, liveme_stats: RO, liveme_list_deploys: RO, liveme_deploy_log: RO, liveme_app_logs: RO, liveme_env_list: RO,
  liveme_database_info: RO, liveme_mailboxes_list: RO, liveme_mail_folders: RO,
  liveme_mail_list: { readOnlyHint: true, openWorldHint: true }, liveme_mail_read: { readOnlyHint: true, openWorldHint: true }, liveme_domain_status: RO, liveme_diagnose: RO,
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
  // 0.13 — the same annotations as the hosted server
  liveme_domain_change: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
  liveme_domain_change_check: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  liveme_domain_change_cancel: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  liveme_domain_remove: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  liveme_address_rename: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
  liveme_audit_site: RO,
  liveme_templates: RO,
  liveme_create_from_template: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
  // 0.14
  liveme_app_logs_watch: RO,
  liveme_wallet_topup_link: RO,
  liveme_sites: RO,
  // 1.1 — the plan, WHOIS privacy, another site
  liveme_plan: RO,
  // 1.3 statistics — the same annotations as the hosted server; the CSV export writes a NEW local file only
  liveme_insights: RO, liveme_stats_live: RO, liveme_alerts: RO,
  // 1.4 Redis — the same annotations as the hosted server
  liveme_redis_info: RO,
  liveme_redis_create: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  liveme_redis_reset_password: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
  liveme_redis_delete: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
  liveme_alerts_set: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  liveme_stats_export: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  liveme_plan_upgrade: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
  liveme_plan_cancel: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
  liveme_plan_resume: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  liveme_domain_privacy: { readOnlyHint: true, openWorldHint: true },
  liveme_domain_privacy_set: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true },
  liveme_site_create: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  // 1.7 hosting controls — the same annotations as the hosted server: settings (versions, build, PHP, web rules), files (read only), logs, scheduled tasks, activity
  liveme_hosting: RO, liveme_files_list: RO, liveme_file_read: RO, liveme_disk_usage: RO, liveme_logs: RO, liveme_tasks: RO, liveme_task_log: RO, liveme_activity: RO,
  liveme_runtime_set: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
  liveme_build_set: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
  liveme_php_set: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
  liveme_web_set: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
  liveme_redirect_set: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
  liveme_redirect_delete: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
  liveme_header_set: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
  liveme_header_delete: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
  liveme_task_create: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  liveme_task_update: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
  liveme_task_delete: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
  liveme_task_run: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  // database backups: making one changes nothing in the database; restoring replaces every table
  liveme_backups: RO,
  liveme_backup_create: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  liveme_backup_restore: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
};

/** Heads the limit-warnings block (liveme's own text). Same wording as the hosted server. */
export const LIMITS_NOTICE = 'liveme account limits — tell the person about these:';

const usd = (c: number) => `$${(c / 100).toFixed(2)}`;
/** The folder that is really read: "." and links resolved, so the person sees what they agree to. */
const realFolder = (p: unknown): string => { const r = resolve(String(p)); try { return realpathSync(r); } catch { return r; } };
const GOES_LIVE = 'It replaces the current version, which stays in the deploy list and can be restored.';
const AS_PREVIEW = 'It gets a preview address for 24 hours, with the secrets and the database of the live site; the live site stays as it is.';
const where = (a: any) => (a.preview ? AS_PREVIEW : GOES_LIVE);
const hasText = (v: unknown) => typeof v === 'string' && v.trim() !== '';
/** Money, deletion, publishing, and everything that lets someone else in (a repository, a mailbox password, a command
 *  that runs on the site): the PERSON is asked in their AI app (MCP elicitation) when it supports that. The question is
 *  built from the call's own arguments; not agreed → the tool fails without calling liveme. Apps without elicitation
 *  keep the confirm rule (the model must pass confirm: true after asking). '' = nothing to ask for these arguments. */
export const ASK_PERSON: Record<string, (a: any) => string> = {
  liveme_deploy_folder: (a) => `Publish the folder ${realFolder(a.path)} on your liveme site? ${where(a)}`,
  liveme_deploy_files: (a) => `Publish ${a.files.length} file${a.files.length === 1 ? '' : 's'} written in this chat (${a.files.slice(0, 3).map((f: any) => f.path).join(', ')}${a.files.length > 3 ? ', …' : ''}) on your liveme site? ${where(a)}`,
  liveme_deploy_from_url: (a) => `Publish the project at ${a.url} on your liveme site? Its code runs with your site's secrets and database. ${where(a)}`,
  liveme_git_connect: (a) => `Connect your liveme site to the GitHub repository ${a.repository} (branch ${a.branch || 'main'})? ${a.autoDeploy === false ? 'It is published when you ask for it.' : 'From then on every push to that branch goes live by itself.'}`,
  liveme_git_deploy: (a) => `Publish the newest commit of your connected GitHub repository? ${where(a)}`,
  liveme_mailboxes_password: (a) => `Set a new password for mailbox #${a.id}${a.password ? ' (the one written in this chat)' : ''}? Email apps that use the old one are signed out.`,
  liveme_task_create: (a) => (hasText(a.command) ? `Run this command on your liveme site on a schedule? It runs with your site's secrets: ${a.command}` : ''),
  liveme_task_update: (a) => (hasText(a.command) ? `Change what the scheduled task ${a.id} runs on your liveme site? It runs with your site's secrets: ${a.command}` : ''),
  liveme_build_set: (a) => { const c = [a.install, a.build, a.start].filter(hasText); return c.length ? `Run ${c.length === 1 ? 'this command' : 'these commands'} at every deploy of your liveme site, with your site's secrets? ${c.join(' · ')}` : ''; },
  liveme_domain_register: (a) => `Register ${a.domain} for ${a.years} year${a.years > 1 ? 's' : ''} and pay ${usd(a.expectedTotalCents)} from your liveme wallet? This cannot be undone.`,
  liveme_domain_renew: (a) => `Renew your domain for ${a.years} more year${a.years > 1 ? 's' : ''} and pay ${usd(a.expectedTotalCents)} from your liveme wallet?`,
  liveme_plan_upgrade: (a) => `Upgrade your liveme plan and pay ${usd(a.expectedTotalCents)} for one ${a.period} from your liveme wallet? It renews by itself until you cancel.`,
  liveme_plan_cancel: () => 'Stop renewing your liveme plan? It runs until the end of the period you paid for; after that, sites beyond the first go offline and are removed 30 days later.',
  liveme_plan_resume: (a) => `Renew your liveme plan automatically and pay ${usd(a.expectedTotalCents)} from your liveme wallet each time${a.period ? `, ${a.period === 'year' ? 'yearly' : 'monthly'} from the next renewal` : ''}?`,
  liveme_domain_privacy_set: (a) => (a.on ? `Switch on WHOIS privacy for your domain${a.expectedTotalCents ? ` and pay ${usd(a.expectedTotalCents)} from your liveme wallet` : ''}?` : 'Switch off WHOIS privacy for your domain? Your details become visible in public lookups, and nothing is refunded.'),
  liveme_redis_reset_password: () => 'Give your site\'s Redis a new password? The app disconnects until it restarts with the new REDIS_URL.',
  liveme_redis_delete: () => 'Delete your site\'s Redis and all of its data? This cannot be undone.',
  liveme_rollback: (a) => `Make deploy ${a.id} live again on your liveme site? The current version is replaced.`,
  liveme_database_import: (a) => `Run this SQL import${a.path ? ` (${String(a.path).split(/[\\/]/).pop()})` : ''} on your liveme database? It can change or delete data.`,
  liveme_promote_preview: (a) => `Make the preview ${a.id} your live site? The current live version is replaced (it can be restored later).`,
  liveme_env_delete: (a) => `Delete the environment variable ${a.key} from your liveme app?`,
  liveme_mailboxes_delete: (a) => `Delete mailbox #${a.id} and all its mail? This cannot be undone.`,
  liveme_dns_delete: (a) => `Delete the ${a.type} record ${a.name} from your domain's DNS?`,
  liveme_domain_change: (a) => `Move your liveme site, email addresses and DNS to ${a.name}? Your current domain keeps working until ${a.name} points to liveme; then it is disconnected.`,
  liveme_address_rename: (a) => `Change your liveme address to ${a.subdomain}.liveme.page? The old address forwards visitors for 30 days, then someone else may take it.`,
  liveme_create_from_template: (a) => (a.preview ? `Publish the "${a.template}" starter at a preview address (your live site stays as it is)?` : `Replace your live liveme site with the "${a.template}" starter? The current version stays in the deploy list and can be restored.`),
  liveme_redirect_delete: (a) => `Delete the redirect from ${a.from} on your liveme site?`,
  liveme_header_delete: (a) => `Stop sending the header ${a.name}${a.path && a.path !== '/*' ? ` for ${a.path}` : ''} on your liveme site?`,
  liveme_task_delete: (a) => `Delete the scheduled task ${a.id} from your liveme site?`,
  liveme_backup_restore: () => 'Restore this backup into your liveme database? Every table is replaced and anything changed since the backup is lost (a safety backup of the current state is made first).',
  liveme_mailboxes_forward: (a) => (a.to?.length ? `Forward the mail of mailbox #${a.id} to ${a.to.join(', ')}${a.keepCopy === false ? ' without keeping a copy' : ''}?` : `Switch off forwarding for mailbox #${a.id}?`),
};

/** Publishing the same thing again is not a new question: one yes per folder, address, … while this server runs. */
const ASK_ONCE: Record<string, (a: any) => string> = {
  liveme_deploy_folder: (a) => `folder ${realFolder(a.path)}`,
  liveme_deploy_files: () => 'files',
  liveme_deploy_from_url: (a) => `url ${a.url}`,
  liveme_git_deploy: () => 'git',
};

/** Tools whose `confirm` is optional in the schema because only some arguments need it. */
const CONFIRM_WHEN: Record<string, (a: any) => boolean> = {
  liveme_task_create: (a) => hasText(a.command),
  liveme_task_update: (a) => hasText(a.command),
  liveme_build_set: (a) => [a.install, a.build, a.start].some(hasText),
};

/** groups: the tool groups to offer (LIVEME_TOOLS) — every group when none were chosen. */
export function registerAllTools(serverIn: McpServer, client: LivemeClient, groups: Set<ToolGroup> = new Set(TOOL_GROUPS)): void {
  const server = Object.create(serverIn) as McpServer;
  const agreed = new Set<string>();   // what the person said yes to while this server runs (ASK_ONCE)
  server.registerTool = ((name: string, cfg: any, cb: any) => {
    if (!toolOffered(name, groups)) return undefined as any;   // a group this connection did not ask for
    if (OUTPUT_SCHEMAS[name] && !cfg.outputSchema) cfg = { ...cfg, outputSchema: OUTPUT_SCHEMAS[name] };
    const ask = ASK_PERSON[name];
    const handler = !ask ? cb : async (args: any, extra: any) => {
      if (CONFIRM_WHEN[name]?.(args) && args.confirm !== true) {
        return { isError: true, content: [{ type: 'text', text: 'Nothing was changed. A command runs on the site with its secrets: show it to the user, and after they agreed call this again with confirm: true.' }] };
      }
      const el = serverIn.server.getClientCapabilities()?.elicitation as { form?: unknown; url?: unknown } | undefined;
      const message = el && (el.form || !el.url) ? ask(args) : '';   // an app that only opens web pages cannot show a question
      const once = message ? ASK_ONCE[name]?.(args) : undefined;
      const known = !!once && (agreed.has(`live ${once}`) || (args.preview === true && agreed.has(`preview ${once}`)));   // a yes to going live covers a preview, not the other way round
      if (message && !known) {
        const t0 = Date.now();
        const r = await serverIn.server.elicitInput({ message, requestedSchema: { type: 'object', properties: {
          confirm: { type: 'boolean', title: 'Confirm', description: message } }, required: ['confirm'] } }, { timeout: 5 * 60_000 }).catch(() => null);
        // An app that runs without a person closes the question at once (Claude Code's `claude -p`: 13 ms). Publishing
        // then goes by confirm: true, as in apps that cannot ask; everything else needs the person.
        const nobody = Date.now() - t0 < 1000 && (!r || r.action === 'cancel');
        if (r?.action === 'accept' && (r.content as any)?.confirm === true) {
          if (once) agreed.add(`${args.preview === true ? 'preview' : 'live'} ${once}`);
        } else if (!(nobody && once)) {
          return { isError: true, content: [{ type: 'text', text: nobody
            ? 'Nothing was changed. This needs the person\'s own yes, and the app closed the question without showing it (it may be running unattended). They can do it in a normal session of the app or in the client area at liveme.dev.'
            : 'Not agreed by the person — nothing was changed.' }] };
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
  registerBuildTools(server, client);
  registerStatsTools(server, client);
  registerRedisTools(server, client);
  registerHostingTools(server, client);
}
