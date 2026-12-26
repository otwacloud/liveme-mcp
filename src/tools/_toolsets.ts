// A copy of liveme-api src/common/mcp-toolsets.ts (a test in liveme-api compares them).
// MCP tool groups — which tools a connection offers. Some AI apps cap the tools they accept across ALL their servers
// (Cursor: about 40), and every tool costs the model context, so a connection may ask for only what it needs:
//   hosted   https://liveme.dev/mcp?tools=core,database      npm   LIVEME_TOOLS=core,database
// "core" (publish, look after the running site) is always included. Nothing chosen = every group, so no existing
// connection loses a tool. The SAME table is used by the npm package (liveme-mcp/src/tools/_toolsets.ts — a test in
// each app keeps them equal). Every tool belongs to exactly one group (mcp-safety.test.ts).

export const TOOLSETS = {
  core: [
    'liveme_status', 'liveme_deploy_folder', 'liveme_deploy_files', 'liveme_deploy_from_url', 'liveme_list_deploys', 'liveme_deploy_log',
    'liveme_rollback', 'liveme_diagnose', 'liveme_check_site', 'liveme_audit_site', 'liveme_app_logs', 'liveme_restart_app',
    'liveme_env_list', 'liveme_env_set', 'liveme_env_delete', 'liveme_preview', 'liveme_promote_preview', 'liveme_discard_preview',
    'liveme_stats', 'liveme_templates', 'liveme_create_from_template', 'liveme_app_logs_watch', 'liveme_sites',
  ],
  git: ['liveme_git_status', 'liveme_git_connect', 'liveme_git_disconnect', 'liveme_git_deploy'],
  database: ['liveme_database_info', 'liveme_database_create', 'liveme_database_schema', 'liveme_database_query', 'liveme_database_import', 'liveme_database_export',
    'liveme_redis_info', 'liveme_redis_create', 'liveme_redis_reset_password', 'liveme_redis_delete', 'liveme_backups', 'liveme_backup_create', 'liveme_backup_restore'],
  // how the site is built, run and served: versions, build, PHP, web rules; its files (read only), logs, scheduled tasks, activity
  hosting: ['liveme_hosting', 'liveme_runtime_set', 'liveme_build_set', 'liveme_php_set', 'liveme_web_set', 'liveme_redirect_set', 'liveme_redirect_delete',
    'liveme_header_set', 'liveme_header_delete', 'liveme_files_list', 'liveme_file_read', 'liveme_disk_usage', 'liveme_logs',
    'liveme_tasks', 'liveme_task_create', 'liveme_task_update', 'liveme_task_delete', 'liveme_task_run', 'liveme_task_log', 'liveme_activity'],
  email: ['liveme_mailboxes_list', 'liveme_mailboxes_create', 'liveme_mailboxes_delete', 'liveme_mailboxes_password', 'liveme_mailboxes_forward', 'liveme_mail_list', 'liveme_mail_read', 'liveme_mail_folders'],
  domains: [
    'liveme_domain_status', 'liveme_domain_attach', 'liveme_domain_check', 'liveme_domain_change', 'liveme_domain_change_check',
    'liveme_domain_change_cancel', 'liveme_domain_remove', 'liveme_address_rename', 'liveme_dns_list', 'liveme_dns_set', 'liveme_dns_delete',
  ],
  money: ['liveme_wallet', 'liveme_wallet_topup_link', 'liveme_domain_search', 'liveme_domain_quote', 'liveme_domain_register', 'liveme_domain_renew', 'liveme_domain_orders',
    'liveme_domain_privacy', 'liveme_domain_privacy_set', 'liveme_plan', 'liveme_plan_upgrade', 'liveme_plan_cancel', 'liveme_plan_resume', 'liveme_site_create'],
  // the detailed statistics, the live minute and the report/alert emails (liveme_stats stays in core); the CSV export is npm-only
  stats: ['liveme_insights', 'liveme_stats_live', 'liveme_stats_export', 'liveme_alerts', 'liveme_alerts_set'],
  support: ['liveme_tickets_list', 'liveme_ticket_get', 'liveme_ticket_open', 'liveme_ticket_reply', 'liveme_ticket_close'],
} as const;
export type ToolGroup = keyof typeof TOOLSETS;
export const TOOL_GROUPS = Object.keys(TOOLSETS) as ToolGroup[];

const GROUP_OF = new Map<string, ToolGroup>();
for (const g of TOOL_GROUPS) for (const n of TOOLSETS[g]) GROUP_OF.set(n, g);
export const groupOf = (tool: string): ToolGroup | undefined => GROUP_OF.get(tool);

/** "core,database" / "all" / "" → the groups a connection gets (core always). Unknown names are ignored. */
export function parseToolsets(raw: unknown): Set<ToolGroup> {
  const words = String(raw ?? '').toLowerCase().split(/[\s,]+/).map((x) => x.trim()).filter(Boolean);
  if (!words.length || words.includes('all')) return new Set(TOOL_GROUPS);
  const out = new Set<ToolGroup>(['core']);
  for (const w of words) if ((TOOL_GROUPS as string[]).includes(w)) out.add(w as ToolGroup);
  return out;
}
export const toolOffered = (tool: string, groups: Set<ToolGroup>) => { const g = groupOf(tool); return !g || groups.has(g); };
