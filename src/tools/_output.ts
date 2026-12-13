// What each MCP tool returns, declared as its outputSchema so an AI app can read the fields instead of parsing text.
// Deliberately permissive (fields optional, extra fields allowed): the schema documents the shape, it must never turn
// a good answer into a validation error. Tools whose result carries text written by OTHERS (logs, visitor stats, a
// page's content, ticket conversations) have NO structured copy on purpose (audit run-3) and so no schema here.
// A copy of liveme-api src/common/mcp-output.ts — the package returns the same API answers, so the same shapes.
import { z } from 'zod';

const any = z.any();
const obj = (shape: z.ZodRawShape) => shape;   // a raw shape: the SDK wraps it in z.object(...) — extra keys allowed below
const loose = <T extends z.ZodRawShape>(shape: T) => z.object(shape).passthrough();
const opt = <T extends z.ZodTypeAny>(t: T) => t.optional().nullable();
const items = obj({ items: z.array(any) });
/** Existing tools: every field optional — the shape is documentation, never a reason to refuse a good answer. */
const relaxed = (shape: z.ZodRawShape): z.ZodRawShape => Object.fromEntries(Object.entries(shape).map(([k, v]) => [k, (v as z.ZodTypeAny).optional().nullable()]));
const domain = loose({ name: z.string(), status: z.string(), sslStatus: opt(z.string()), nameservers: opt(z.array(z.string())), change: opt(any) });

const SCHEMAS: Record<string, z.ZodRawShape> = {
  liveme_status: obj({ id: opt(z.number()), status: opt(z.string()), subdomain: opt(z.string()), url: opt(z.string()), limits: opt(any), usage: opt(any),
    site: opt(any), preview: opt(any), domain: opt(any), previousAddress: opt(any), addressChangeAvailableAt: opt(z.string()) }),
  liveme_list_deploys: items,
  liveme_restart_app: obj({ restarted: opt(z.boolean()) }),
  liveme_env_list: items,
  liveme_env_set: obj({ key: opt(z.string()) }),
  liveme_env_delete: obj({ deleted: opt(z.boolean()) }),
  liveme_rollback: obj({ id: opt(z.string()), status: opt(z.string()) }),
  liveme_preview: obj({ preview: opt(loose({ deployId: opt(z.string()), url: opt(z.string()), kind: opt(z.string()), expiresAt: opt(z.string()) })) }),
  liveme_promote_preview: obj({ id: opt(z.string()) }),
  liveme_discard_preview: obj({ discarded: opt(z.boolean()) }),
  liveme_templates: obj({ templates: z.array(loose({ id: z.string(), title: z.string(), runtime: z.string(), database: z.boolean() })) }),
  liveme_git_status: obj({ connected: opt(z.boolean()), repository: opt(z.string()), branch: opt(z.string()), autoDeploy: opt(z.boolean()) }),
  liveme_git_connect: obj({ repository: opt(z.string()), branch: opt(z.string()), webhookUrl: opt(z.string()) }),
  liveme_git_disconnect: obj({ disconnected: opt(z.boolean()) }),
  liveme_database_info: obj({ exists: z.boolean(), name: opt(z.string()), username: opt(z.string()), host: opt(z.string()), port: opt(z.number()), sizeMb: opt(z.number()) }),
  liveme_database_create: obj({ name: opt(z.string()), username: opt(z.string()), password: opt(z.string()), host: opt(z.string()), port: opt(z.number()) }),
  liveme_database_schema: obj({ database: opt(z.string()), tables: opt(z.array(any)) }),
  liveme_database_import: obj({ statements: opt(z.number()), done: opt(z.boolean()) }),
  liveme_database_export: obj({ url: opt(z.string()), expiresAt: opt(z.string()) }),
  liveme_mailboxes_list: obj({ domain: opt(z.string()), limit: opt(z.number()), mailboxes: z.array(any), imap: opt(z.string()), smtp: opt(z.string()) }),
  liveme_mailboxes_create: obj({ email: z.string(), imap: opt(z.string()), smtp: opt(z.string()), password: opt(z.string()) }),
  liveme_mailboxes_delete: obj({ deleted: opt(z.boolean()) }),
  liveme_mailboxes_password: obj({ updated: z.boolean(), password: opt(z.string()), passwordShownOnce: opt(z.boolean()) }),
  liveme_mailboxes_forward: obj({ email: z.string(), forward: opt(any) }),
  liveme_mail_folders: obj({ email: z.string(), folders: z.array(z.string()) }),
  liveme_domain_status: obj({ name: opt(z.string()), status: opt(z.string()), sslStatus: opt(z.string()), nameservers: opt(z.array(z.string())), change: opt(any), items: opt(any) }),
  liveme_domain_attach: obj({ name: z.string(), status: z.string(), nameservers: opt(z.array(z.string())), next: opt(z.string()) }),
  liveme_domain_check: obj({ name: opt(z.string()), status: opt(z.string()), ssl: opt(z.string()), nameserversFound: opt(z.array(z.string())), problem: opt(z.string()) }),
  liveme_domain_change: obj({ how: z.enum(['replaced', 'staged', 'switched']), domain: opt(domain) }),
  liveme_domain_change_check: obj({ status: opt(z.string()), problem: opt(z.string()), nameserversFound: opt(z.array(z.string())), domain: opt(domain) }),
  liveme_domain_change_cancel: obj({ cancelled: z.boolean(), domain: opt(domain) }),
  liveme_domain_remove: obj({ removed: z.boolean(), howTo: z.string(), url: z.string() }),
  liveme_address_rename: obj({ subdomain: z.string(), url: z.string(), previous: opt(loose({ name: z.string(), until: z.string() })) }),
  liveme_dns_list: obj({ domain: z.string(), editable: opt(z.boolean()), managed: z.array(any), custom: z.array(any), limits: opt(any) }),
  liveme_dns_set: obj({ domain: opt(z.string()), record: opt(any) }),
  liveme_dns_delete: obj({ deleted: opt(z.boolean()) }),
  liveme_wallet_topup_link: obj({ url: z.string(), amountCents: opt(z.number()), balanceCents: opt(z.number()), note: opt(z.string()) }),
  liveme_wallet: obj({ balanceCents: z.number(), currency: opt(z.string()), addFundsUrl: opt(z.string()), transactions: opt(z.array(any)) }),
  liveme_domain_search: obj({ results: opt(z.array(any)), items: opt(z.array(any)) }),
  liveme_domain_quote: obj({ domain: opt(z.string()), totalCents: opt(z.number()), walletBalanceCents: opt(z.number()) }),
  liveme_domain_register: obj({ id: opt(z.string()), status: opt(z.string()) }),
  liveme_domain_renew: obj({ id: opt(z.string()), status: opt(z.string()) }),
  liveme_domain_orders: items,
  liveme_tickets_list: obj({ tickets: z.array(any), limits: opt(any) }),
  liveme_ticket_open: obj({ number: z.string(), url: opt(z.string()), diagnosisAttached: opt(z.boolean()) }),
  liveme_ticket_reply: obj({ ok: opt(z.boolean()) }),
  liveme_ticket_close: obj({ ok: opt(z.boolean()) }),
  liveme_sites: obj({ plan: z.string(), allowed: z.number(), current: z.number().nullable(), canSwitch: opt(z.boolean()), sites: z.array(any), note: opt(z.string()) }),
  liveme_plan: obj({ plan: z.string(), offered: opt(z.boolean()), prices: opt(any), limits: opt(any), balanceCents: opt(z.number()), note: opt(z.string()) }),
  liveme_plan_upgrade: obj({ plan: z.string(), until: opt(any), note: opt(z.string()) }),
  liveme_plan_cancel: obj({ plan: z.string(), renews: opt(z.boolean()), until: opt(any), note: opt(z.string()) }),
  liveme_plan_resume: obj({ plan: z.string(), renews: opt(z.boolean()), until: opt(any), note: opt(z.string()) }),
  liveme_domain_privacy: obj({ applies: z.boolean(), state: opt(z.string()), pricePerYearCents: opt(z.number()), turnOnCents: opt(z.number()) }),
  liveme_domain_privacy_set: obj({ applies: z.boolean(), state: opt(z.string()) }),
  liveme_redis_info: obj({ exists: z.boolean(), available: opt(z.boolean()), limitMb: opt(z.number()), engine: opt(z.string()), status: opt(z.string()), host: opt(z.string()),
    port: opt(z.number()), maxMb: opt(z.number()), usedBytes: opt(z.number()), keys: opt(z.number()), envSet: opt(z.boolean()) }),
  liveme_redis_create: obj({ host: opt(z.string()), port: opt(z.number()), password: opt(z.string()), url: opt(z.string()), passwordShownOnce: opt(z.boolean()), note: opt(z.string()) }),
  liveme_redis_reset_password: obj({ password: z.string(), url: z.string(), passwordShownOnce: opt(z.boolean()), envUpdated: opt(z.boolean()), note: opt(z.string()) }),
  liveme_redis_delete: obj({ deleted: z.boolean() }),
  liveme_alerts: obj({ available: z.boolean(), weekly: z.boolean(), down: z.boolean(), errors: z.boolean(), spike: z.boolean() }),
  liveme_alerts_set: obj({ available: z.boolean(), weekly: z.boolean(), down: z.boolean(), errors: z.boolean(), spike: z.boolean() }),
  liveme_stats_export: obj({ saved: z.string(), bytes: z.number() }),
  liveme_site_create: obj({ id: z.number(), subdomain: z.string(), url: opt(z.string()), note: opt(z.string()) }),
};

/** New in 1.13 — their results are built for MCP, so their required fields are exact. */
const EXACT = new Set(['liveme_alerts', 'liveme_alerts_set', 'liveme_stats_export', 'liveme_sites', 'liveme_wallet_topup_link', 'liveme_templates', 'liveme_domain_change', 'liveme_domain_change_cancel', 'liveme_domain_remove', 'liveme_address_rename']);
/** Every schema allows fields it does not list (passthrough → no "additionalProperties: false"): MCP CLIENTS validate the
 *  result too, and an answer with one more field than the schema names must never be refused (1.13.0 shipped strict
 *  objects and the official client rejected liveme_status — fixed in 1.13.1, test: "clients accept extra fields"). */
export const OUTPUT_SCHEMAS: Record<string, z.ZodTypeAny> = Object.fromEntries(Object.entries(SCHEMAS).map(([k, v]) => [k, z.object(EXACT.has(k) ? v : relaxed(v)).passthrough()]));
