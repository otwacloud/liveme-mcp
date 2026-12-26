import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { LivemeClient } from '../client/http';
import { confirmRequired } from '../guards/confirm';
import { jsonResult, safeHandler } from './_helpers';
import { domainName } from './_schemas';

const RECORD_TYPES = ['A', 'AAAA', 'CNAME', 'TXT', 'MX', 'SRV'] as const;
const confirmPrice = z.literal(true).describe('Must be exactly `true`, and only after the person approved the exact total.');
const expected = z.number().int().positive().describe('The total in cents from liveme_domain_quote that the person approved. A different price is refused (price_changed).');

/** Wallet, domain registration (paid from the wallet) and DNS records — same tools as the hosted MCP. */
export function registerMoneyTools(server: McpServer, client: LivemeClient): void {
  server.registerTool('liveme_wallet', {
    title: 'Wallet balance',
    description: "The account's USD wallet: balance and the latest transactions. Domains are paid ONLY from this balance; the person adds funds by card or PayPal at https://liveme.dev/dashboard/wallet (an AI tool cannot top up).",
    inputSchema: {},
  }, safeHandler(async () => {
    const w = await client.request<{ balanceCents: number; currency: string; transactions: unknown[] }>('/v1/wallet');
    return jsonResult({ balanceCents: w.balanceCents, currency: w.currency, addFundsUrl: 'https://liveme.dev/dashboard/wallet', transactions: (w.transactions ?? []).slice(0, 30) });
  }));

  server.registerTool('liveme_domain_search', {
    title: 'Search domain names',
    description: 'Whether a domain can be registered and its price per year (USD). A bare name ("myapp") is checked under the six most popular extensions; a full name ("myapp.dev") under its own. minYears > 1: the registry sells it for at least that many years (.ai: 2). One domain per account. Each result has the first-year price (priceCents) and the yearly renewal price (renewCents); `suggestions` are similar names that are free to register.',
    inputSchema: { name: z.string().min(1).max(253).describe('A name ("myapp") or a full domain ("myapp.dev").'),
      full: z.boolean().optional().describe('true: check the name under every extension liveme offers (about 50) instead of the six most popular, and return more suggestions.') },
  }, safeHandler(async ({ name, full }: { name: string; full?: boolean }) => jsonResult(await client.request('/v1/domains/search', { query: full ? { name, full: '1' } : { name } }))));

  server.registerTool('liveme_domain_quote', {
    title: 'Quote a domain',
    description: "The exact price of registering a domain (or, with renew: true, renewing the account's registered domain): total per term, renewal price, minimum term, plus the wallet balance. Show the total to the person BEFORE registering or renewing, and pass it as expectedTotalCents.",
    inputSchema: { domain: domainName.optional(), renew: z.boolean().optional() },
  }, safeHandler(async ({ domain, renew }: { domain?: string; renew?: boolean }) => {
    const [quote, w] = await Promise.all([
      client.request<Record<string, unknown>>('/v1/domain-orders/quote', { query: renew ? { renew: '1' } : { domain } }),
      client.request<{ balanceCents: number }>('/v1/wallet'),
    ]);
    return jsonResult({ ...quote, walletBalanceCents: w.balanceCents });
  }));

  server.registerTool('liveme_domain_register', {
    title: 'Register a domain (pays from the wallet)',
    description: "Registers the domain and pays from the wallet — real money, cannot be undone. Only after the person approved the exact total from liveme_domain_quote. Owner details: the person's last registration (or liveme's default contact). liveme sets the nameservers, DNS, mail records and SSL itself. insufficient_funds → tell the person how much to add; price_changed → quote again.",
    inputSchema: { domain: domainName, years: z.number().int().min(1).max(10), expectedTotalCents: expected, confirm: confirmPrice,
      privacy: z.boolean().optional().describe('WHOIS privacy (hides the owner details in public lookups): a paid option per year — liveme_domain_quote gives privacyPerYearCents; include privacyPerYearCents × years in expectedTotalCents when true. Default false.') },
  }, safeHandler(async (a: { domain: string; years: number; expectedTotalCents: number; confirm: true; privacy?: boolean }) =>
    jsonResult(await client.request('/v1/domain-orders', { method: 'POST', body: a }))));

  server.registerTool('liveme_domain_renew', {
    title: 'Renew the domain (pays from the wallet)',
    description: "Renews the account's registered domain and pays from the wallet — real money. Only after the person approved the exact total from liveme_domain_quote with renew: true.",
    inputSchema: { years: z.number().int().min(1).max(10), expectedTotalCents: expected, confirm: confirmPrice },
  }, safeHandler(async (a: { years: number; expectedTotalCents: number; confirm: true }) =>
    jsonResult(await client.request('/v1/domain-orders/renew', { method: 'POST', body: a }))));

  server.registerTool('liveme_domain_orders', {
    title: 'Domain orders',
    description: 'Registration and renewal orders with their status (paid → registered, or failed → refunded to the wallet).',
    inputSchema: {},
  }, safeHandler(async () => jsonResult(await client.request('/v1/domain-orders'))));

  server.registerTool('liveme_dns_list', {
    title: 'DNS records',
    description: "The DNS records of the account's domain: the ones liveme manages (site, mail — locked) and the custom ones.",
    inputSchema: {},
  }, safeHandler(async () => jsonResult(await client.request('/v1/domain/dns'))));

  server.registerTool('liveme_dns_set', {
    title: 'Set a DNS record',
    description: 'Creates or replaces one custom record set. name: "@" for the domain itself or a label like "api". type: A, AAAA, CNAME, TXT, MX or SRV. values: one or more (CNAME: exactly one). ttl: 300, 900, 3600, 14400 or 86400. The site (@ and www A), mail (MX, SPF, DMARC, DKIM) and certificate records are managed by liveme; TXT values at "@" are kept alongside liveme\'s SPF.',
    inputSchema: { name: z.string().min(1).max(200), type: z.enum(RECORD_TYPES), values: z.array(z.string().min(1).max(2048)).min(1).max(10), ttl: z.number().int().optional() },
  }, safeHandler(async (a: { name: string; type: string; values: string[]; ttl?: number }) =>
    jsonResult(await client.request('/v1/domain/dns', { method: 'PUT', body: a, idempotent: true }))));

  server.registerTool('liveme_dns_delete', {
    title: 'Delete a DNS record',
    description: "Deletes one custom record set (name + type). liveme's own records cannot be deleted. Ask the user first.",
    inputSchema: { name: z.string().min(1).max(200), type: z.enum(RECORD_TYPES), ...confirmRequired },
  }, safeHandler(async ({ name, type }: { name: string; type: string; confirm: true }) =>
    jsonResult(await client.request('/v1/domain/dns', { method: 'DELETE', body: { name, type }, idempotent: true }))));

  server.registerTool('liveme_wallet_topup_link', {
    title: 'Link to add funds',
    description: 'A link to the wallet page with the amount already filled in, for the USER to open and pay by card or PayPal (an AI tool never pays). Use it when liveme_domain_register / liveme_domain_renew failed with insufficient_funds — pass the missing amount (shortCents) or the total.',
    inputSchema: { amountCents: z.number().int().min(100).max(1_000_000).optional().describe('The amount to fill in, in cents (min $1).') },
  }, safeHandler(async ({ amountCents }: { amountCents?: number }) => {
    const dollars = amountCents ? (Math.ceil(amountCents) / 100).toFixed(2) : null;
    const w = await client.request<{ balanceCents?: number }>('/v1/wallet').catch(() => null);
    return jsonResult({ url: `${client.apiBase}/dashboard/wallet${dollars ? `?deposit=${dollars}` : ''}`, amountCents: amountCents ?? null, balanceCents: w?.balanceCents ?? null,
      note: 'Give the user this link. They pay in their browser; the balance updates as soon as the payment goes through — then try the purchase again.' });
  }));

  // ── the plan, WHOIS privacy, another site (1.1) — the same tools as the hosted MCP ──
  const day = (v: unknown) => { const d = new Date(String(v)); return Number.isNaN(d.getTime()) ? String(v ?? '') : d.toISOString().slice(0, 10); };
  type Plan = { plan: string; period?: string | null; until?: string | null; renews?: boolean; offered?: boolean };
  const confirmPlain = z.literal(true).describe('Must be exactly `true`. Ask the person first.');

  server.registerTool('liveme_plan', {
    title: 'Your plan',
    description: "The account's plan: which plan it is on, until when and whether it renews, what the other plan includes (sites, disk, bandwidth, email, app limits), the prices per month and per year, and the wallet balance. Read this before liveme_plan_upgrade and show the person the exact price.",
    inputSchema: {},
  }, safeHandler(async () => {
    const v = await client.request<Plan>('/v1/plan');
    return jsonResult({ ...v, note: v.plan !== 'free' ? (v.renews ? `Renews on ${day(v.until)} from the wallet. liveme_plan_cancel stops the renewal.` : `Ends on ${day(v.until)} and does not renew. liveme_plan_resume turns renewal back on.`)
      : v.offered ? 'To upgrade: show the person the price for the period they want, then call liveme_plan_upgrade with that price as expectedTotalCents. It is paid from the wallet.' : 'An upgrade is not offered right now.' });
  }));

  server.registerTool('liveme_plan_upgrade', {
    title: 'Upgrade the plan (pays from the wallet)',
    description: "Upgrades the account's plan and pays the first period from the wallet — real money. Only after the person approved the exact price from liveme_plan (prices.monthCents or prices.yearCents). The new limits apply at once and the plan renews by itself from the wallet until it is cancelled. insufficient_funds → liveme_wallet_topup_link with the missing amount; price_changed → read liveme_plan again.",
    inputSchema: { period: z.enum(['month', 'year']), expectedTotalCents: z.number().int().positive().describe('The price in cents from liveme_plan that the person approved.'), confirm: confirmPrice },
  }, safeHandler(async (a: { period: 'month' | 'year'; expectedTotalCents: number; confirm: true }) =>
    jsonResult({ ...(await client.request<Plan>('/v1/plan/upgrade', { method: 'POST', body: a })), note: 'The plan is active and the new limits apply now.' })));

  server.registerTool('liveme_plan_cancel', {
    title: 'Stop renewing the plan',
    description: "Stops the plan's renewal. Nothing is refunded and nothing changes now: the plan runs until the end of the period already paid, then the account is on the free plan — its first site carries on, any other sites go offline and are kept for 30 days before they are removed. Only after the person agreed. liveme_plan_resume undoes it while the plan is still running.",
    inputSchema: { confirm: confirmPlain },
  }, safeHandler(async () => {
    const v = await client.request<Plan>('/v1/plan/cancel', { method: 'POST', body: {} });
    return jsonResult({ ...v, note: `Renewal is off. The plan runs until ${day(v.until)}.` });
  }));

  server.registerTool('liveme_plan_resume', {
    title: 'Resume renewing the plan',
    description: "Turns the plan's renewal back on (after liveme_plan_cancel, while the plan is still running), and optionally switches the billing period from the next renewal. The next renewal is paid from the wallet — only after the person agreed to its price: pass the price of that period from liveme_plan (prices.monthCents or prices.yearCents) as expectedTotalCents. price_changed → read liveme_plan again.",
    inputSchema: { period: z.enum(['month', 'year']).optional().describe('Switch to monthly or yearly from the next renewal. Leave out to keep the current period.'),
      expectedTotalCents: z.number().int().positive().describe('What the next renewal will take from the wallet, in cents, as the person saw it.'), confirm: confirmPlain },
  }, safeHandler(async ({ period, expectedTotalCents }: { period?: 'month' | 'year'; expectedTotalCents: number; confirm: true }) => {
    const agreed = { confirm: true, expectedTotalCents };
    // the period first: what is agreed is the price of the renewal that will really come
    if (period && period !== (await client.request<Plan>('/v1/plan')).period) await client.request<Plan>('/v1/plan/period', { method: 'PUT', body: { period, ...agreed }, idempotent: true });
    const v = await client.request<Plan>('/v1/plan/resume', { method: 'POST', body: agreed });
    return jsonResult({ ...v, note: `Renews on ${day(v.until)} from the wallet.` });
  }));

  server.registerTool('liveme_domain_privacy', {
    title: 'WHOIS privacy of the domain',
    description: "WHOIS privacy for the domain registered through liveme (hides the owner's details in public lookups): whether it is on, the price per year, and what switching it on now would cost (turnOnCents — the rest of the current registration term in whole years; 0 while a paid period is still running). applies: false when the account has no domain registered here.",
    inputSchema: {},
  }, safeHandler(async () => jsonResult(await client.request('/v1/domain/privacy'))));

  server.registerTool('liveme_domain_privacy_set', {
    title: 'Switch WHOIS privacy on or off',
    description: 'Switches WHOIS privacy on or off for the domain registered through liveme. Switching ON may cost money (liveme_domain_privacy gives turnOnCents): pay only after the person approved that exact amount, and pass it as expectedTotalCents (leave it out when turnOnCents is 0). Switching OFF makes the owner\'s name, address and phone public and refunds nothing; the paid period stays, so switching back on before it ends is free. privacy_not_supported → the registry does not offer it for this ending, and any payment is refunded.',
    inputSchema: { on: z.boolean(), expectedTotalCents: z.number().int().min(0).optional(), ...confirmRequired },
  }, safeHandler(async (a: { on: boolean; expectedTotalCents?: number; confirm: true }) =>
    jsonResult(await client.request('/v1/domain/privacy', { method: 'PUT', body: { on: a.on, confirm: a.confirm, expectedTotalCents: a.expectedTotalCents || undefined } }))));

  server.registerTool('liveme_site_create', {
    title: 'Add another site',
    description: "Creates another site for the person at <subdomain>.liveme.page. Needs a plan with room for more sites (liveme_plan shows sites.count of sites.allowed); otherwise it fails with sites_need_plus or sites_limit_reached. THIS connection keeps acting on its own site: to publish to the new one, the person selects it in the client area (Sites) and connects their AI app there, or makes an API key for it.",
    inputSchema: { subdomain: z.string().min(3).max(40).describe('The address to take: lowercase letters, digits and hyphens.') },
  }, safeHandler(async ({ subdomain }: { subdomain: string }) => {
    const r = await client.request<{ id: number; subdomain: string; url: string }>('/v1/sites', { method: 'POST', body: { subdomain } });
    return jsonResult({ ...r, note: `Created ${r.url}. This connection still acts on its own site — to publish to the new one, the person selects it in the client area (Sites) and connects there.` });
  }));
}
