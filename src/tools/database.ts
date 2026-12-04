import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { LivemeClient } from '../client/http';
import { jsonResult, safeHandler } from './_helpers';

export function registerDatabaseTools(server: McpServer, client: LivemeClient): void {
  server.registerTool(
    'liveme_database_info',
    {
      title: 'Database details',
      description: "Shows the site's MySQL-compatible database (name, user, host, size) if it has one. The password is not shown again.",
      inputSchema: {},
    },
    safeHandler(async () => jsonResult(await client.request('/v1/database'))),
  );

  server.registerTool(
    'liveme_database_create',
    {
      title: 'Create the database',
      description:
        'Creates the one free MySQL-compatible (MariaDB) database for the site and returns its connection details. ' +
        'The password is shown ONCE — store it with liveme_env_set (e.g. DATABASE_URL) right away.',
      inputSchema: {},
    },
    safeHandler(async () => jsonResult(await client.request('/v1/database', { method: 'POST', idempotent: true }))),
  );
}
