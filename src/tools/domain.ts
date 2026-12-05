import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { LivemeClient } from '../client/http';
import { z } from 'zod';
import { confirmRequired } from '../guards/confirm';
import { jsonResult, safeHandler } from './_helpers';
import { domainName } from './_schemas';

export function registerDomainTools(server: McpServer, client: LivemeClient): void {
  server.registerTool(
    'liveme_domain_status',
    {
      title: 'Domain status',
      description: "Shows the user's own domain on liveme: whether its nameservers point to liveme yet, and its free SSL certificate.",
      inputSchema: {},
    },
    safeHandler(async () => jsonResult(await client.request('/v1/domain'))),
  );

  server.registerTool(
    'liveme_domain_attach',
    {
      title: 'Connect the user’s own domain',
      description:
        'Connects a domain the user already owns (1 per account). Returns the two nameservers (ns1/ns2.liveme.cloud) the ' +
        'user must set at their registrar; liveme then manages the DNS records and issues a free SSL certificate.',
      inputSchema: { name: domainName },
    },
    safeHandler(async ({ name }: { name: string }) => jsonResult(await client.request('/v1/domain', { method: 'POST', body: { name, mode: 'own' }, idempotent: true }))),
  );

  // ── 0.13: change to another domain, remove it, rename the liveme address ──
  server.registerTool(
    'liveme_domain_change',
    {
      title: 'Change to another domain',
      description:
        'Moves the site to another domain the user owns, without losing anything. A domain that is not working yet is simply ' +
        'replaced. A working one stays in service while the new one is prepared; the user then sets the NEW domain’s ' +
        'nameservers to ns1.liveme.cloud and ns2.liveme.cloud, and as soon as the registry shows them liveme switches everything ' +
        'over by itself (site, mailboxes with their mail, forwards, DNS records, a new SSL certificate) and emails the user. ' +
        'After the switch the old domain is disconnected — mail to its addresses is no longer delivered. Cancelled after 14 days ' +
        'if the new domain never points to liveme.',
      inputSchema: { name: domainName, ...confirmRequired },
    },
    safeHandler(async ({ name }: { name: string }) => jsonResult(await client.request('/v1/domain/change', { method: 'POST', body: { name }, idempotent: true, timeoutMs: 60_000 }))),
  );
  server.registerTool(
    'liveme_domain_change_check',
    {
      title: 'Check the domain change',
      description: 'Checks at the registry whether the new domain of a change in progress points to liveme yet; when it does, everything is switched over now (status "switched"). Otherwise status "waiting" with what the registry lists.',
      inputSchema: {},
    },
    safeHandler(async () => jsonResult(await client.request('/v1/domain/change/check', { method: 'POST', timeoutMs: 120_000 }))),
  );
  server.registerTool(
    'liveme_domain_change_cancel',
    { title: 'Cancel the domain change', description: 'Cancels a domain change in progress. The current domain stays and nothing else changes.', inputSchema: {} },
    safeHandler(async () => jsonResult(await client.request('/v1/domain/change', { method: 'DELETE', idempotent: true }))),
  );
  server.registerTool(
    'liveme_domain_remove',
    {
      title: 'Remove the domain',
      description:
        "Removing the own domain deletes its email addresses with all their stored mail, so the owner has to confirm it " +
        'in the client area (liveme.cloud → Domain & SSL → Remove domain) with their two-factor code, passkey or an emailed ' +
        'code. This tool only explains that and gives the link — it removes nothing. To move to another domain without ' +
        'losing anything use liveme_domain_change.',
      inputSchema: {},
    },
    safeHandler(async () => jsonResult({
      removed: false,
      howTo: 'Open the link, press Remove domain, type the domain name and confirm with your two-factor code, passkey or the emailed code.',
      url: 'https://liveme.cloud/dashboard/domain',
    })),
  );
  server.registerTool(
    'liveme_address_rename',
    {
      title: 'Rename the liveme address',
      description:
        'Changes the free <name>.liveme.cloud address. 5–30 characters (a–z, 0–9, single hyphens); some names are reserved. The ' +
        'old address keeps sending visitors to the new one for 30 days, then it is released. Once every 30 days. The own domain, ' +
        'email and DNS are not affected.',
      inputSchema: { subdomain: z.string().min(5).max(30).regex(/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/, 'Lowercase letters, digits and inner hyphens.').describe('The new name, without .liveme.cloud'), ...confirmRequired },
    },
    safeHandler(async ({ subdomain }: { subdomain: string }) => jsonResult(await client.request('/v1/account/address', { method: 'POST', body: { subdomain }, idempotent: true, timeoutMs: 60_000 }))),
  );
}
