# liveme-mcp

[![npm](https://img.shields.io/npm/v/liveme-mcp?label=npm&color=0a66c2)](https://www.npmjs.com/package/liveme-mcp)
[![CI](https://github.com/otwacloud/liveme-mcp/actions/workflows/ci.yml/badge.svg)](https://github.com/otwacloud/liveme-mcp/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-555)](LICENSE)
[![Node](https://img.shields.io/node/v/liveme-mcp)](https://www.npmjs.com/package/liveme-mcp)

Publish your project to the internet from your AI assistant. **liveme.dev** hosts it for free —
static sites, Hugo and Jekyll, PHP and Laravel, Node, Python, Go, Rust and Ruby apps — and this [Model Context Protocol](https://modelcontextprotocol.io)
server lets Claude, Cursor, Windsurf, VS Code and other MCP clients deploy it, read its logs, store its
secrets, and manage its database, mailboxes and domain.

You say *"put this on liveme"*, and the AI packs the project folder, uploads it, and gives you the live URL.

## Quickest: one command

```bash
npx -y liveme-mcp init
```

It connects this computer (you confirm a code in the browser) and adds liveme to every AI tool it finds — Claude
Code, Claude Desktop, Cursor, Windsurf and VS Code. Only a `liveme` entry is added: your other servers stay as they
are, and a backup of each changed file is written next to it. `--dry-run` shows what it would change; `--only cursor`
limits it to one tool. Restart your AI tool afterwards. Run it in a new terminal, not inside a project you did not write.

Prefer to do it by hand? The two steps below are what `init` does.

## 1. Connect this computer

In the liveme client area open **Connect your AI** and copy the code (it looks like `LM-XXXX-XXXX`), then:

```bash
npx -y liveme-mcp login
```

The key is saved in `~/.config/liveme/credentials.json`, readable only by you. Codes last 10 minutes and work once.
`npx -y liveme-mcp whoami` shows which site this computer is connected to.

## 2. Add it to your AI tool

`--prefix=/` matters: without it, npx first looks for a program of that name in the project that is open.

**Claude Code**

```bash
claude mcp add -s user liveme -- npx -y --prefix=/ liveme-mcp@latest
```

**Claude Desktop** — `claude_desktop_config.json`

```json
{
  "mcpServers": {
    "liveme": { "command": "npx", "args": ["-y", "--prefix=/", "liveme-mcp@latest"] }
  }
}
```

**Cursor** — `~/.cursor/mcp.json` (or `.cursor/mcp.json` in the project)

```json
{
  "mcpServers": {
    "liveme": { "command": "npx", "args": ["-y", "--prefix=/", "liveme-mcp@latest"] }
  }
}
```

**Windsurf** — in Cascade open the MCP menu → *Open MCP config file*, then press the refresh button

```json
{
  "mcpServers": {
    "liveme": { "command": "npx", "args": ["-y", "--prefix=/", "liveme-mcp@latest"] }
  }
}
```

**VS Code** — `.mcp.json` at the root of the project (or *MCP: Add Server* → *Command (stdio)*)

```json
{
  "mcpServers": {
    "liveme": { "type": "stdio", "command": "npx", "args": ["-y", "--prefix=/", "liveme-mcp@latest"] }
  }
}
```

**OpenAI Codex** (CLI and IDE extension) — `~/.codex/config.toml`

```toml
[mcp_servers.liveme]
command = "npx"
args = ["-y", "--prefix=/", "liveme-mcp@latest"]
```

Setup steps for every app, checked against each app's own documentation: https://liveme.dev/docs/mcp

Prefer an environment variable over `login`? Set `LIVEME_API_KEY=lm_…` (create a key in the client area under
API keys) in the server's `env` block.

### Hosted alternative (no install)

Chat apps that cannot run a local command (claude.ai, ChatGPT and other remote-MCP clients) can use the hosted
server instead:

```
https://liveme.dev/mcp
```

and you **sign in with liveme** when the app asks (OAuth) — no key to copy. A client without sign-in support can
send the header `Authorization: Bearer lm_…` instead. The hosted server cannot read files on your computer, so
`liveme_deploy_folder` is only available in this local package; the hosted one deploys files the AI writes or a
public URL.

## Tools

| Tool | What it does |
|---|---|
| `liveme_deploy_folder` | Packs a local folder and publishes it. Reports each stage while it builds (unpacking, installing, building, starting), then checks that the site answers and returns the live URL — or the likely cause of a failure and the fix |
| `liveme_deploy_files` | Publishes files written inline by the AI |
| `liveme_deploy_from_url` | Publishes a public `.zip` / `.tar.gz` or GitHub repository |
| `liveme_templates` · `liveme_create_from_template` | Starter projects in one call — static, React + Vite, Express or Flask with the database wired, PHP |
| `liveme_audit_site` | After a deploy: a fix-list for the page, its files and links (missing files, broken links, blocked http:// files, missing title / viewport…) |
| `liveme_git_connect` · `liveme_git_deploy` · `liveme_git_status` · `liveme_git_disconnect` | Connect a GitHub repository: every push to its branch deploys by itself |
| `liveme_list_deploys` · `liveme_deploy_log` | Deploy history; one deploy with its current stage and build log |
| `liveme_diagnose` | Why a deploy failed or the app misbehaves, and what to change (start script, port, missing package, lock file, database host, environment variable…) |
| `liveme_check_site` | Requests the live site and the custom domain: status code, response time, certificate |
| `liveme_rollback` | Makes an earlier deploy live again (asks for confirmation) |
| `liveme_status` · `liveme_stats` | Site URL, what is live, usage of the plan's limits · visitors, requests, bandwidth |
| `liveme_insights` · `liveme_stats_live` · `liveme_stats_export` | The Statistics page (paid plan): history up to 12 months against the period before, people vs bots and AI assistants, countries, devices, speed, failed pages · what is happening right now · save it as CSV |
| `liveme_alerts` · `liveme_alerts_set` | The weekly summary and the alert emails (site down, error surge, traffic jump) — see and switch them |
| `liveme_sites` · `liveme_site_create` | All the sites of your account and which one this connection acts on · add another when your plan has room |
| `liveme_plan` · `liveme_plan_upgrade` · `liveme_plan_cancel` · `liveme_plan_resume` | Your plan and what it includes · change it, paid from your wallet and only with your approval of the exact price |
| `liveme_app_logs` · `liveme_app_logs_watch` · `liveme_restart_app` | Output of the running app · follow it live for up to a minute · restart it |
| `liveme_env_list` · `liveme_env_set` · `liveme_env_delete` | Secrets such as `OPENAI_API_KEY`, stored encrypted |
| `liveme_hosting` · `liveme_runtime_set` · `liveme_build_set` | How the site is built and run: the Node.js / Python / PHP version (your project's own files are followed when nothing is set), project folder, install / build / start command, output folder |
| `liveme_php_set` · `liveme_web_set` | PHP memory, time and upload limits, timezone · single-page fallback or your own 404 page, www or bare domain |
| `liveme_redirect_set` · `liveme_redirect_delete` · `liveme_header_set` · `liveme_header_delete` | Redirects (`/blog/*` → `/news/:splat`) and response headers (Cache-Control, Content-Security-Policy, CORS) |
| `liveme_tasks` · `liveme_task_create` · `liveme_task_update` · `liveme_task_delete` · `liveme_task_run` · `liveme_task_log` | Scheduled tasks: run a command or open a page of your site every few minutes, nightly, weekly — with each run's result and output |
| `liveme_files_list` · `liveme_file_read` · `liveme_disk_usage` | A read-only look at the files of the live version and the data folder, and at what uses the disk space |
| `liveme_logs` · `liveme_activity` | Visitor, web server and PHP error logs · what was changed on the site, by whom |
| `liveme_backups` · `liveme_backup_create` · `liveme_backup_restore` | Database backups: nightly and by hand; restoring asks you first and makes a safety backup |
| `liveme_database_info` · `liveme_database_create` | The free MariaDB (MySQL-compatible) database |
| `liveme_redis_info` · `liveme_redis_create` · `liveme_redis_reset_password` · `liveme_redis_delete` | The site's own Redis (Valkey, Redis-compatible; paid plan) — sets `REDIS_URL` for the app, reachable by that app only |
| `liveme_mailboxes_list` · `liveme_mailboxes_create` · `liveme_mailboxes_password` · `liveme_mailboxes_forward` · `liveme_mailboxes_delete` | Up to 3 mailboxes on your domain; new password; forwarding to your own address |
| `liveme_mail_list` · `liveme_mail_read` · `liveme_mail_folders` | Read the email in your mailboxes — only after you allow it on the Mail page of the client area. Never sends, deletes or marks mail as read |
| `liveme_domain_status` · `liveme_domain_attach` | Use your own domain (set its nameservers to ns1/ns2.liveme.dev) |
| `liveme_domain_change` · `liveme_domain_change_check` · `liveme_domain_change_cancel` | Move to another domain without losing anything — switches by itself when the new domain points to liveme |
| `liveme_domain_remove` · `liveme_address_rename` | Remove the domain · a new name.liveme.page address (the old one forwards for 30 days) |
| `liveme_domain_search` · `liveme_domain_quote` | Find a domain to register and its exact price |
| `liveme_domain_register` · `liveme_domain_renew` | Register or renew, paid from your liveme wallet — only with your approval of the exact total |
| `liveme_domain_privacy` · `liveme_domain_privacy_set` | WHOIS privacy for a domain registered here: its state and price · switch it on or off |
| `liveme_wallet` · `liveme_domain_orders` · `liveme_wallet_topup_link` | Wallet balance and history, domain orders · a link to add the missing amount (you pay in your browser) |
| `liveme_dns_list` · `liveme_dns_set` · `liveme_dns_delete` | Your own DNS records (A, AAAA, CNAME, TXT, MX, SRV) |
| `liveme_ticket_open` · `liveme_tickets_list` · `liveme_ticket_get` · `liveme_ticket_reply` · `liveme_ticket_close` | Support tickets with liveme staff — the AI shows you the text first and can attach the diagnosis |

## Narrower API keys

When you create a key in the client area (Connect your AI → API keys) you choose what it may do: **full**, **read only**,
**deploy only** (read and publish — for CI or GitHub Actions; no settings, DNS, email, database changes or money) or
**everything except money** (no domain purchases, plan changes or top-ups). liveme refuses anything else with a clear message.

## Fewer tools (LIVEME_TOOLS)

Some AI apps accept only so many tools across all their servers (Cursor: about 40). Set `LIVEME_TOOLS` in the
server's `env` block to offer only some groups — `core` (publish and look after the site) is always on:

```json
{ "mcpServers": { "liveme": { "command": "npx", "args": ["-y", "--prefix=/", "liveme-mcp@latest"], "env": { "LIVEME_TOOLS": "core,database,domains" } } } }
```

Groups: `core`, `git`, `database`, `hosting`, `email`, `domains`, `money`, `stats`, `support`. Not set = every tool. The hosted server takes the
same choice as `https://liveme.dev/mcp?tools=core,database`.

## Preview first

Every deploy tool takes `preview: true`: the version is built but not made live, and gets its own address (`https://p--….liveme.page`) for 24 hours while the live site stays as it is. `liveme_promote_preview` makes it live (after you confirm), `liveme_discard_preview` ends it.

## Database

`liveme_database_schema` lists the tables and columns, `liveme_database_query` runs one read-only statement (up to 500 rows), and `liveme_database_import` runs a local `.sql` / `.sql.gz` file (up to 50 MB) statement by statement after you confirm. `liveme_database_export` saves a backup of the whole database as a `.sql` file on your computer.

## Prompts and resources

Ready-made tasks your AI app can offer by name:

| Prompt | What it does |
|---|---|
| `publish` | Deploys the project folder, follows the build, fixes what fails, returns the live address |
| `site_down` | Finds out why the site is down or showing errors and says what to change — changes nothing by itself |
| `site_report` | How the site is doing over a week, month, quarter or year — visitors, bots, countries, speed, failing pages — changes nothing |
| `connect_domain` | Puts the site on a domain you own, or a new one paid from the wallet after you approve the total |
| `setup_email` | Creates a mailbox on your domain and returns the mail-app settings |

Resources to attach as context: `liveme://site`, `liveme://deploys/latest` (with the build log), `liveme://dns`, and guides under `liveme://guides/`.

## What gets uploaded

`liveme_deploy_folder` respects `.gitignore` and `.livemeignore` (same syntax), also those of the folders above it in
the same git repository, and never follows links that point outside the folder. It always leaves out:

- `node_modules`, `.git`, virtualenvs and caches
- files with keys or passwords: every `.env` file, private keys and key stores, `.npmrc`, `.mcp.json`, `.netrc` and
  similar, the settings folders of AI apps and command-line tools, and any file that contains your liveme key — give
  the app its values with `liveme_env_set` instead
- the exports `liveme_database_export` and `liveme_stats_export` saved

It never publishes your home folder. Limits: 200 MB and 20,000 files per upload, and the space left on your account.

liveme detects what the project is: static (or Hugo / Jekyll), PHP (Composer, Laravel), or a Node, Python, Go, Rust or Ruby app. To override it, add a `liveme.json` (`kind`: static, php, app, node, python, go, rust or ruby):

```json
{ "kind": "app", "build": "npm run build", "start": "node server.js" }
```

## MCP Registry

Listed in the official [MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers?search=dev.liveme) as **`dev.liveme/liveme`** — this package (stdio) and the hosted server `https://liveme.dev/mcp` (Streamable HTTP, sign-in with liveme).

## Versions

`liveme-mcp@latest` always starts the newest version; `liveme-mcp@1.8.0` pins one, and
`npx -y liveme-mcp --version` prints the one you run. Versions follow semver: a major version means a tool or one
of its inputs was removed or renamed. What changed in every release — this package and the hosted server — is on
the [changelog](https://liveme.dev/docs/mcp/changelog) and in [CHANGELOG.md](CHANGELOG.md); each version also has
a [GitHub release](https://github.com/otwacloud/liveme-mcp/releases).

## Security

Your key is stored only on your computer, files with keys are never uploaded, publishing and everything that deletes,
opens access or costs money needs your approval, and text written by others is returned as data. Report a problem
privately — see
[SECURITY.md](SECURITY.md).

## About this repository

The source of the published package. It is updated from liveme's main repository with every release, so pull
requests cannot be merged here — open an [issue](https://github.com/otwacloud/liveme-mcp/issues) instead. Setup
help: [liveme.dev/docs/mcp](https://liveme.dev/docs/mcp).

## License

MIT
