import { z } from 'zod';
import { DEPLOY_ID } from './_helpers';

export const deployId = z.string().regex(DEPLOY_ID, 'A deploy id is 6–32 lowercase letters or digits.').describe('Deploy id from liveme_list_deploys.');
export const envKey = z.string().regex(/^[A-Za-z_][A-Za-z0-9_]{0,127}$/, 'Use letters, digits and _ (not starting with a digit).').describe('Variable name, e.g. OPENAI_API_KEY.');
export const mailboxLocal = z.string().regex(/^[a-z0-9](?:[a-z0-9._-]{0,62}[a-z0-9])?$/, 'Use lowercase letters, digits, dot, dash or underscore.')
  .describe('The part before @, e.g. "hello" for hello@yourdomain.com.');
export const domainName = z.string().toLowerCase()
  .regex(/^(?=.{4,253}$)(?!-)([a-z0-9-]{1,63}(?<!-)\.)+[a-z]{2,63}$/, 'That does not look like a domain name (e.g. example.com).')
  .describe('The domain, e.g. example.com (no https://, no path).');

/** A project-relative file path: no absolute paths, no `..`, no backslashes. */
export const projectPath = z.string().min(1).max(512)
  .refine((p) => !p.startsWith('/') && !p.includes('\\') && !p.split('/').some((s) => s === '..' || s === ''), 'Use a relative path like "index.html" or "src/app.js" (no leading /, no "..").');

export const deployFile = z.object({
  path: projectPath.describe('Path inside the project, e.g. "index.html" or "assets/app.js".'),
  content: z.string().max(10 * 1024 * 1024).describe('File content. Text as-is, or base64 when encoding is "base64".'),
  encoding: z.enum(['utf8', 'base64']).optional().describe('Default "utf8". Use "base64" for images and other binary files.'),
});

export const deployFiles = z.array(deployFile).min(1).max(2000)
  .refine((files) => new Set(files.map((f) => f.path)).size === files.length, 'Each path may appear only once.');
