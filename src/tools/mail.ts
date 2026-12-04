import { randomBytes } from 'crypto';
import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { LivemeClient } from '../client/http';
import { confirmRequired } from '../guards/confirm';
import { jsonResult, safeHandler } from './_helpers';
import { mailboxLocal } from './_schemas';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';

export function generatePassword(length = 20): string {
  const bytes = randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i++) out += ALPHABET[bytes[i] % ALPHABET.length];
  return out;
}

export function registerMailTools(server: McpServer, client: LivemeClient): void {
  server.registerTool(
    'liveme_mailboxes_list',
    {
      title: 'List mailboxes',
      description: "Lists the email addresses on the user's domain (up to 3 are free).",
      inputSchema: {},
    },
    safeHandler(async () => jsonResult(await client.request('/v1/mailboxes'))),
  );

  server.registerTool(
    'liveme_mailboxes_create',
    {
      title: 'Create a mailbox',
      description:
        "Creates an email address on the user's own domain (needs an active domain; up to 3). Returns the address, the " +
        'password (shown once) and the mail server settings for the user’s email app.',
      inputSchema: {
        local: mailboxLocal,
        password: z.string().min(12).max(128).optional().describe('Optional. A strong password is generated when omitted.'),
      },
    },
    safeHandler(async ({ local, password }: { local: string; password?: string }) => {
      const pw = password || generatePassword();
      const created = await client.request<Record<string, unknown>>('/v1/mailboxes', { method: 'POST', body: { local, password: pw }, idempotent: true });
      return jsonResult({ ...created, password: pw, note: 'Give the password to the user now — liveme will not show it again.' });
    }),
  );

  server.registerTool(
    'liveme_mailboxes_delete',
    {
      title: 'Delete a mailbox',
      description: 'Deletes an email address and ALL its mail. Ask the user first.',
      inputSchema: { id: z.union([z.string().min(1).max(64), z.number().int().positive()]).describe('Mailbox id from liveme_mailboxes_list.'), ...confirmRequired },
    },
    safeHandler(async ({ id }: { id: string | number; confirm: true }) =>
      jsonResult(await client.request(`/v1/mailboxes/${encodeURIComponent(String(id))}`, { method: 'DELETE' })),
    ),
  );

  server.registerTool(
    'liveme_mailboxes_password',
    {
      title: 'Set a mailbox password',
      description:
        'Sets a new password for one mailbox (id from liveme_mailboxes_list), e.g. when the user forgot it. Without a password ' +
        'a strong one is generated and returned once. Mail apps signed in with the old password need the new one.',
      inputSchema: {
        id: z.union([z.string().min(1).max(64), z.number().int().positive()]).describe('Mailbox id from liveme_mailboxes_list.'),
        password: z.string().min(12).max(128).optional().describe('Optional. A strong password is generated when omitted.'),
      },
    },
    safeHandler(async ({ id, password }: { id: string | number; password?: string }) => {
      const pw = password || generatePassword();
      await client.request(`/v1/mailboxes/${encodeURIComponent(String(id))}`, { method: 'PATCH', body: { password: pw } });
      return jsonResult(password ? { updated: true } : { updated: true, password: pw, note: 'Give the password to the user now — liveme will not show it again.' });
    }),
  );

  server.registerTool(
    'liveme_mailboxes_forward',
    {
      title: 'Forward a mailbox',
      description:
        "Sends the mail that arrives in one mailbox (id from liveme_mailboxes_list) on to up to 2 other addresses, e.g. the user's " +
        'Gmail. keepCopy (default true) also keeps it in the mailbox. to: [] switches forwarding off. Mail that looks like spam is ' +
        'refused instead of forwarded. The account owner gets an email about every change. Only for addresses the user gave you.',
      inputSchema: {
        id: z.union([z.string().min(1).max(64), z.number().int().positive()]).describe('Mailbox id from liveme_mailboxes_list.'),
        to: z.array(z.string().email().max(320)).max(2).describe('Addresses to forward to; [] switches forwarding off.'),
        keepCopy: z.boolean().optional().describe('Default true: also keep the mail in the mailbox.'),
      },
    },
    safeHandler(async ({ id, to, keepCopy }: { id: string | number; to: string[]; keepCopy?: boolean }) =>
      jsonResult(await client.request(`/v1/mailboxes/${encodeURIComponent(String(id))}/forward`, { method: 'PUT', body: { to, keepCopy }, idempotent: true })),
    ),
  );
}
