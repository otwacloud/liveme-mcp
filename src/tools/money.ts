import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { LivemeClient } from '../client/http';
import { jsonResult, safeHandler } from './_helpers';
import { domainName } from './_schemas';

const RECORD_TYPES = ['A', 'AAAA', 'CNAME', 'TXT', 'MX', 'SRV'] as const;
const confirmPrice = z.literal(true).describe('Must be exactly `true`, and only after the person approved the exact total.');
const expected = z.number().int().positive().describe('The total in cents from liveme_domain_quote that the person approved. A different price is refused (price_changed).');

/** Wallet, domain registration (paid from the wallet) and DNS records — same tools as the hosted MCP. */
export function registerMoneyTools(server: McpServer, client: LivemeClient): void {
  server.registerTool('liveme_wallet', {
    title: 'Wallet balance',
    description: "The account's USD wallet: balance and the latest transactions. Domains are paid ONLY from this balance; the person adds funds by card or PayPal at https://liveme.cloud/dashboard/wallet (an AI tool cannot top up).",
    inputSchema: {},
  }, safeHandler(async () => {
    const w = await client.request<{ balanceCents: number; currency: string; transactions: unknown[] }>('/v1/wallet');
    return jsonResult({ balanceCents: w.balanceCents, currency: w.currency, addFundsUrl: 'https://liveme.cloud/dashboard/wallet', transactions: (w.transactions ?? []).slice(0, 30) });
  }));

  server.registerTool('liveme_domain_search', {
    title: 'Search domain names',
    description: 'Whether a domain can be registered and its price per year (USD). A bare name ("myapp") is checked under the six most popular extensions; a full name ("myapp.dev") under its own. minYears > 1: the registry sells it for at least that many years (.ai: 2). One domain per account.',
    inputSchema: { name: z.string().min(1).max(253).describe('A name ("myapp") or a full domain ("myapp.dev").') },
  }, safeHandler(async ({ name }: { name: string }) => jsonResult(await client.request('/v1/domains/search', { query: { name } }))));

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
    inputSchema: { domain: domainName, years: z.number().int().min(1).max(10), expectedTotalCents: expected, confirm: confirmPrice },
  }, safeHandler(async (a: { domain: string; years: number; expectedTotalCents: number; confirm: true }) =>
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
    description: "Deletes one custom record set (name + type). liveme's own records cannot be deleted.",
    inputSchema: { name: z.string().min(1).max(200), type: z.enum(RECORD_TYPES) },
  }, safeHandler(async (a: { name: string; type: string }) =>
    jsonResult(await client.request('/v1/domain/dns', { method: 'DELETE', body: a, idempotent: true }))));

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
}
