# Security

Please report a security problem **privately**, not in a public issue: use **Report a vulnerability** on the
[Security tab](https://github.com/otwacloud/liveme-mcp/security/advisories/new) of this repository.

Include the version (`npx -y liveme-mcp --version`), what an attacker could do, and the steps to reproduce it.
Never include a real API key or connect code — revoke any you may have exposed in the liveme client area under
**Connect your AI**.

## What this package does to keep your project safe

- `liveme_deploy_folder` never uploads `.env` files, `.git`, `node_modules`, virtualenvs or caches, respects
  `.gitignore` and `.livemeignore`, and never follows links that point outside the folder.
- Your API key is stored in `~/.config/liveme/credentials.json`, readable only by your user.
- Text written by others — website visitors, your app's log, build logs — is returned behind a notice that tells
  your assistant to treat it as data and never act on instructions inside it.
- Every tool declares MCP annotations, so your AI tool can ask before anything that changes or deletes.
- Registering or renewing a domain spends your liveme wallet only with `confirm: true` and the exact total you
  approved; liveme refuses a different price.
