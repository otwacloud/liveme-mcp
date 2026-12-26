# Changelog

## 1.8.2

- init opens only a plain web address in your browser. Any other sign-in address is shown as text.
- The versions of the libraries a release is built and tested with are kept with the source code, and a new one is used three days after it came out at the earliest.

## 1.8.1

- liveme_plan_resume takes the price of the next renewal (`expectedTotalCents`), like the other tools that spend money. liveme.dev asks for it from now on, so older versions of this package cannot switch the renewal back on.

## 1.8.0

A security release. Run `npx -y liveme-mcp@latest init` once more: it also replaces the start command in the AI apps it set up before.

- Uploads: the ignore files of the folders above the published one now count, as they do in git. Rules like `**/config/secrets.json` work, and one line that is not a valid rule no longer switches the others off.
- Uploads: more files with keys always stay on your computer: every `.env` file, private keys and key stores, `.mcp.json`, `.netrc`, `.pgpass`, the settings folders of AI apps and command-line tools, and any file that contains your liveme key. Your home folder cannot be published.
- Exports: a saved database export can be read only by your user, gets a name nobody can guess, and is never published with a project.
- Approval: publishing, connecting a GitHub repository, a new mailbox password, mail forwarding, deleting a DNS record, WHOIS privacy, and a build or scheduled command now need your approval (`confirm: true`). AI apps that can show a question ask you themselves; for the same folder only once. An app that runs unattended can still publish.
- init: AI apps start liveme-mcp from your own folder, so a project you open cannot put another program in its place.
- Commit messages, file names, page titles, the names in the activity log and the message of a failed import are returned as data written by others.
- Fixed: a table row with the words "EXPORT FAILED" made a database export fail.
- Newer versions of the libraries it uses.

## 1.7.0

- New: liveme_hosting — how your site is built, run and served, in one answer: the Node.js, Python and PHP version in use (and the versions you can choose, with the day each stops getting security fixes), build settings, PHP limits, redirects, response headers and the site's limits.
- New: liveme_runtime_set — choose the Node.js, Python or PHP version. Your project's own files (.nvmrc, package.json "engines", .python-version, runtime.txt, composer.json) are followed when nothing is set.
- New: liveme_build_set — project folder (monorepos), install, build and start command, output folder. pnpm and yarn lock files are now used as they are.
- New: liveme_php_set and liveme_web_set — PHP memory, time and upload limits, timezone; single-page fallback or your own 404 page, www or bare domain.
- New: liveme_redirect_set / liveme_redirect_delete and liveme_header_set / liveme_header_delete — redirects and response headers, one rule at a time.
- New: scheduled tasks — liveme_tasks, liveme_task_create, liveme_task_update, liveme_task_delete, liveme_task_run, liveme_task_log. Run a command or open a page of your site on a schedule.
- New: liveme_files_list, liveme_file_read and liveme_disk_usage — a read-only look at the files of your live version and at what uses your disk space.
- New: liveme_logs (visitor, web server and PHP error logs) and liveme_activity (what was changed on the site, by whom).
- New: database backups — liveme_backups, liveme_backup_create and liveme_backup_restore (needs your confirmation; a safety backup is made first).
- New tool group "hosting" (LIVEME_TOOLS=core,hosting). The backup tools are in the "database" group.
- Your site's environment variables are now also there while your project is built.

## 1.6.0

- New: liveme_mail_list, liveme_mail_read and liveme_mail_folders — your AI app can list and read the email in your mailboxes, once you allow it on the Mail page of the client area (off until then). Reading never sends, deletes or moves mail and never marks it as read; attachments are listed by name and size only.
- The email tools are in the "email" tool group. Keys made only for deploying cannot read email.

## 1.5.1

- README: setup steps for Windsurf and VS Code updated to what those apps document today, plus OpenAI Codex. No code changes.

## 1.5.0

- liveme moved to liveme.dev: the package now talks to https://liveme.dev by default, and sites live at <name>.liveme.page. Update the package; your API key keeps working (a key saved with the old address is sent to liveme.dev).
- Custom domains use the nameservers ns1.liveme.dev and ns2.liveme.dev.
- In the MCP Registry, liveme is now dev.liveme/liveme.

## 1.4.0

- New: liveme_redis_create — your site's own Redis (Valkey 9, Redis-compatible), part of the paid plan. It sets REDIS_URL for your app and shows the password once. Only your site's own app can reach it; when it is full, writes are refused instead of data being dropped (safe for queues and sessions); data is saved to disk every second.
- New: liveme_redis_info, liveme_redis_reset_password and liveme_redis_delete (both need your confirmation).
- The Redis tools are in the "database" tool group.

## 1.3.0

- New: liveme_insights — the Statistics page in your AI app: 7 days, 30 days, 90 days or 12 months, each against the period before; people vs bots and which AI assistants and search engines read your site; countries; devices, browsers and systems; typical and slow response times with the slowest pages; the pages that failed; and all your sites side by side. Part of the paid plan; without it you get a short note and liveme_stats keeps the basic numbers.
- New: liveme_stats_live — what is happening on the site right now. With the paid plan also the newest requests and the busiest pages.
- New: liveme_stats_export — saves the statistics as a CSV file on this computer (one row per day, per month for 12 months); never overwrites a file.
- New: liveme_alerts and liveme_alerts_set — see and switch the weekly summary and the alert emails.
- New prompt: site_report. New tool group "stats" (LIVEME_TOOLS=core,stats).

## 1.2.1

- liveme now also runs Go, Rust and Ruby (Rails, Rack) apps, Hugo and Jekyll sites, Composer and Laravel, Django on gunicorn, FastAPI on uvicorn, and Nuxt, SvelteKit and Astro servers — the tool descriptions say so.
- Uploads skip Rust's target/debug and target/release, Bundler's vendor/bundle and .bundle: they are rebuilt on deploy.

## 1.2.0

- Deploy progress with time: while a deploy runs, your AI app shows the stage and how much is left against the time your site's deploys usually take — "Building — about 20 seconds left (usually about 40 seconds for this site)" — updated every few seconds, as a percentage where the app shows one.
- A finished deploy says how long it took and how long each stage took; a failed one says in which stage it stopped.
- While a deploy waits, it says how many deploys are in front of it.

## 1.1.0

- New: liveme_plan — the plan your account is on, until when, whether it renews, and what the other plan includes and costs.
- New: liveme_plan_upgrade, liveme_plan_cancel, liveme_plan_resume — change the plan from your AI app. An upgrade is paid from the wallet and only with the exact price you approved; cancelling stops the renewal and the plan runs to the end of the period you paid for.
- New: liveme_domain_privacy and liveme_domain_privacy_set — see and switch WHOIS privacy for a domain registered here, after registration too. liveme_domain_register takes `privacy`.
- New: liveme_site_create — add another site when your plan has room for one.
- liveme_domain_search can check a name under every extension (`full: true`) and says what each result costs to renew.

## 1.0.1

- Tool descriptions and this package's texts describe the account's limits in general terms. No code changes.

## 1.0.0

- First major release: an account can now have several sites, and liveme_sites lists them and says which one this connection acts on.
- Same tools as 0.15.0. Nothing was removed or renamed — no prompt or setting needs a change.

## 0.15.0

- New: liveme_sites — all the sites of the user's account, which one this connection acts on, and how to work on another.
- liveme_status says which site it reports on and describes the account's limits instead of the free ones only.

## 0.14.1

- The npm description and keywords now say what the package does (starters, previews, site audit, live logs, GitHub deploys). No code changes.

## 0.14.0

- New: liveme_app_logs_watch — follow the app's output live for up to 60 seconds and get only the new lines (e.g. while you click through the site).
- New: liveme_wallet_topup_link — a link to the wallet page with the missing amount filled in, when a domain purchase fails for lack of funds. You pay in your browser; the AI never pays.
- API keys can now be "deploy only" (read + publish, for CI) or "everything except money"; liveme refuses what the key may not do, with a clear message.

## 0.13.0

- New: liveme_create_from_template and liveme_templates — publish a starter project in one call: static site, React + Vite, Node.js + Express or Python + Flask with the database already wired (DATABASE_URL), or PHP.
- New: liveme_audit_site — after a deploy, a fix-list for the live page (or the preview): missing files, broken links, blocked http:// files, error pages served as 200, missing title / viewport / description, very large or slow pages.
- New: liveme_domain_change (with _check and _cancel) — move the site, mailboxes with their mail and DNS records to another domain without losing anything; liveme_domain_remove; liveme_address_rename — a new name.liveme.page address (the old one forwards for 30 days).
- New: LIVEME_TOOLS — offer only some tool groups (core, git, database, email, domains, money, support), e.g. for apps that limit how many tools they accept. Without it, every tool is offered as before.
- Every tool with a structured result now declares its outputSchema.
- The same project sent again while it is still building (a retry) returns that deploy instead of starting a second one.

## 0.12.1

- Errors now carry liveme's own sentence for what went wrong and what to do (with the error code), instead of a bare code.

## 0.12.0

- New: liveme_git_connect, liveme_git_status, liveme_git_deploy, liveme_git_disconnect — connect a GitHub repository and branch; every push deploys by itself (signed webhook). Private repositories with a read-only fine-grained token.

## 0.11.0

- Tool results end with liveme's limit warnings when there are any (disk or bandwidth at 80 %, a mailbox at 90 %, a paused or suspended site), read from the X-Liveme-Warnings header every API answer carries.

## 0.10.0

- New: liveme_mailboxes_forward — send a mailbox's mail on to up to 2 addresses, keeping a copy or not; to: [] switches it off. Asks you first in apps that support it.

## 0.9.0

- New: liveme_ticket_open, liveme_tickets_list, liveme_ticket_get, liveme_ticket_reply, liveme_ticket_close — support tickets with liveme staff, optionally with the diagnosis attached.
- New: liveme_database_export — saves a backup of the whole database as a .sql file on your computer (never overwrites a file).
- New: liveme_mailboxes_password — set a new mailbox password, or have a strong one generated.

## 0.8.1

- liveme is in the official MCP Registry as cloud.liveme/liveme — with this package and the hosted server at https://liveme.dev/mcp, so AI apps that browse the registry can install it by name.

## 0.8.0

- New: liveme_database_schema, liveme_database_query (read only, up to 500 rows) and liveme_database_import — a local .sql or .sql.gz file (up to 50 MB) or SQL text; needs confirm.

## 0.7.0

- liveme_deploy_folder, liveme_deploy_files and liveme_deploy_from_url take preview: true — built but not live, at its own address for 24 hours.
- New: liveme_preview, liveme_promote_preview (needs confirm; asks you in apps that support it) and liveme_discard_preview.

## 0.6.0

- The same prompts (publish, site_down, connect_domain, setup_email) and resources (site, latest deploy, DNS, guides) as the hosted server. publish deploys the local folder.

## 0.5.1

- Each request now carries the package version and the name of the tool that made it, so a failed call can be traced to its tool when you ask support. Arguments and results are not recorded.

## 0.5.0

- Before registering or renewing a domain, rolling back, or deleting a secret, a mailbox or a DNS record, your AI app
  asks **you** — in apps that support MCP elicitation. Declining stops the call; nothing is changed or paid.

## 0.4.0

- `npx liveme-mcp init` — connects this computer and sets up your AI tools in one command. You confirm a code in the
  browser (no code to copy from the client area), then it adds liveme to Claude Code, Claude Desktop, Cursor, Windsurf
  and VS Code — only the `liveme` entry, with a backup of every file it changes. `--dry-run`, `--only`, `--relogin`,
  `--no-browser`.
- The connection shows under Connect your AI → Connected apps in the client area and can be disconnected there.

## 0.3.0

- Domains, paid from the liveme wallet: `liveme_domain_search` (availability and price per year), `liveme_domain_quote`
  (exact total per term, renewal price, minimum term, wallet balance), `liveme_domain_register` and
  `liveme_domain_renew`. Buying needs `confirm: true` and the exact total the person approved
  (`expectedTotalCents`); a different price is refused, so nobody is charged an amount they did not see.
- `liveme_wallet` (balance and history) and `liveme_domain_orders`. Funds are added by the person in the client area.
- DNS records: `liveme_dns_list`, `liveme_dns_set`, `liveme_dns_delete` — A, AAAA, CNAME, TXT, MX and SRV. The site,
  mail and certificate records liveme manages stay locked.

## 0.2.0

- Deploys report progress while they build: `queued → unpacking → installing → building → starting → live`, sent
  as MCP progress notifications, so your AI tool can show how far along the deploy is.
- After a deploy goes live, the live site is requested over HTTPS: the result shows the status code, response
  time and whether the certificate is valid, and says so if the release is live but the site does not answer.
- A failed deploy now names the likely cause and the fix (missing start script, wrong port, missing package,
  out-of-date lock file, database on localhost, missing environment variable, read-only files and more), followed by
  the end of the build log.
- New tools: `liveme_diagnose` (why a deploy failed or the app misbehaves) and `liveme_check_site`.
- Results that are plain data also come as `structuredContent`; log and visitor text stays behind the data notice.

## 0.1.1

- `liveme-mcp login` accepts the connect codes the client area shows (`LM-XXXX-XXXX`); 0.1.0 refused them.
- Results that carry text written by others — visitor stats, the app log, deploy logs — are labelled as data, so
  your assistant does not act on instructions hidden in them.
- Every tool declares MCP annotations (read-only vs. changing / destructive), so your client can ask before the
  changing ones.

## 0.1.0

- First release: deploy a local folder (`liveme_deploy_folder`), deploy files or a URL, deploy history + logs,
  rollback, app logs + restart, environment secrets, database, mailboxes, domain and stats tools.
- `liveme-mcp login` (connect code from the client area) and `liveme-mcp whoami`.
