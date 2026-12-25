# Security

Please report a security problem **privately**, not in a public issue: use **Report a vulnerability** on the
[Security tab](https://github.com/otwacloud/liveme-mcp/security/advisories/new) of this repository.

Include the version (`npx -y liveme-mcp --version`), what an attacker could do, and the steps to reproduce it.
Never include a real API key or connect code — revoke any you may have exposed in the liveme client area under
**Connect your AI**.

## What this package does to keep your project safe

- `liveme_deploy_folder` never uploads files with keys or passwords (`.env` files, private keys, `.mcp.json` and
  others), database exports, `.git`, `node_modules`, virtualenvs or caches. It respects `.gitignore` and
  `.livemeignore`, also those of the folders above, never follows links that point outside the folder, and refuses
  your home folder.
- Your API key is stored in `~/.config/liveme/credentials.json`, readable only by your user.
- Text written by others — website visitors, your app's log, build logs — is returned behind a notice that tells
  your assistant to treat it as data and never act on instructions inside it.
- Publishing, deleting, and everything that lets someone else in (a repository, a mailbox password, forwarding, a
  command that runs on the site) needs `confirm: true`; AI tools that can show a question ask you directly.
- Every tool declares MCP annotations, so your AI tool can ask before anything that changes or deletes.
- `init` makes AI tools start this package from your own folder, so a project you open cannot replace it.
- Registering or renewing a domain spends your liveme wallet only with `confirm: true` and the exact total you
  approved; liveme refuses a different price.
