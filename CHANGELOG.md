# Changelog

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
