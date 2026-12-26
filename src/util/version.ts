import { readFileSync } from 'fs';
import { join } from 'path';

let cached: { name: string; version: string } | null = null;

export function packageInfo(): { name: string; version: string } {
  if (cached) return cached;
  try {
    const raw = readFileSync(join(__dirname, '..', '..', 'package.json'), 'utf-8');
    const pkg = JSON.parse(raw) as { name?: string; version?: string };
    cached = { name: pkg.name || 'liveme-mcp', version: pkg.version || '0.0.0' };
  } catch {
    cached = { name: 'liveme-mcp', version: '0.0.0' };
  }
  return cached;
}
