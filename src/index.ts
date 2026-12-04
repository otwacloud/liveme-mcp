#!/usr/bin/env node
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createServer } from './server';
import { login, whoami } from './login';
import { init } from './init';
import { readEnv } from './util/env';
import { packageInfo } from './util/version';

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  const cmd = argv[0];
  if (cmd === '--version' || cmd === '-v') {
    const pkg = packageInfo();
    process.stdout.write(`${pkg.name} ${pkg.version}\n`);
    return;
  }
  if (cmd === '--help' || cmd === '-h' || cmd === 'help') return printHelp();
  if (cmd === 'init') process.exit(await init(argv.slice(1)));
  if (cmd === 'login') process.exit(await login(argv.slice(1)));
  if (cmd === 'whoami') process.exit(await whoami());
  if (cmd && cmd !== 'serve') {
    process.stderr.write(`Unknown command "${cmd}". Run liveme-mcp --help.\n`);
    process.exit(2);
  }

  let env;
  try {
    env = readEnv();
  } catch (err: unknown) {
    process.stderr.write(`[liveme-mcp] ${err instanceof Error ? err.message : String(err)}\n`);
    process.exit(1);
  }
  const server = createServer(env);
  await server.connect(new StdioServerTransport());
  const shutdown = async (): Promise<void> => {
    try { await server.close(); } catch { /* best effort */ }
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
}

function printHelp(): void {
  const pkg = packageInfo();
  process.stdout.write(
    `${pkg.name} ${pkg.version}\n\n` +
      'Publish and manage your liveme.cloud site from your AI assistant (Model Context Protocol).\n\n' +
      'Usage:\n' +
      '  liveme-mcp                 Start the MCP server on stdio (your AI tool runs this)\n' +
      '  liveme-mcp init            Connect this computer and set up Claude, Cursor, Windsurf, VS Code\n' +
      '                             (--dry-run, --no-browser, --relogin, --only cursor,vscode)\n' +
      '  liveme-mcp login           Connect this computer with a code from the client area\n' +
      '  liveme-mcp login --code X  Same, without the prompt\n' +
      '  liveme-mcp whoami          Show which site this computer is connected to\n' +
      '  liveme-mcp --version\n\n' +
      'Environment (optional — `login` stores the key for you):\n' +
      '  LIVEME_API_KEY   API key (lm_…)\n' +
      '  LIVEME_API_URL   Default https://liveme.cloud\n',
  );
}

main().catch((err: unknown) => {
  process.stderr.write(`[liveme-mcp] fatal: ${err instanceof Error ? err.stack || err.message : String(err)}\n`);
  process.exit(1);
});
