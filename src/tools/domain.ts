import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { LivemeClient } from '../client/http';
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
}
