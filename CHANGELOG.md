# Changelog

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
