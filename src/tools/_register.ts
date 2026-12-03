import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { LivemeClient } from '../client/http';
import { registerAccountTools } from './account';
import { registerDeployTools } from './deploys';
import { registerAppTools } from './app';
import { registerEnvTools } from './env';
import { registerDatabaseTools } from './database';
import { registerMailTools } from './mail';
import { registerDomainTools } from './domain';

export function registerAllTools(server: McpServer, client: LivemeClient): void {
  registerAccountTools(server, client);
  registerDeployTools(server, client);
  registerAppTools(server, client);
  registerEnvTools(server, client);
  registerDatabaseTools(server, client);
  registerMailTools(server, client);
  registerDomainTools(server, client);
}
