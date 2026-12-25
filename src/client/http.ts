import { AsyncLocalStorage } from 'async_hooks';
import { randomUUID } from 'crypto';
import { LivemeApiError, mapHttpError } from './errors';
import { packageInfo } from '../util/version';

export interface LivemeClientOptions {
  apiKey: string;
  apiBase: string;
  timeoutMs?: number;
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  query?: Record<string, string | number | boolean | undefined>;
  body?: unknown;
  form?: FormData;
  /** Attaches an Idempotency-Key so a retried tool call cannot act twice. */
  idempotent?: boolean;
  timeoutMs?: number;
}

/** The tool a request is made for — set by the tool wrapper (tools/_register.ts), sent as X-Liveme-Tool so liveme can
 *  show which tools are used and which fail (SA usage). Only the tool name: never arguments or results. */
export const toolContext = new AsyncLocalStorage<string>();
/** Limit warnings liveme sent during the current tool call (X-Liveme-Warnings) — appended to the tool's result. */
export const warningsContext = new AsyncLocalStorage<Set<string>>();
export function collectWarnings(res: Response): void {
  const bag = warningsContext.getStore(); const h = res.headers.get('x-liveme-warnings');
  if (!bag || !h) return;
  try { for (const w of JSON.parse(Buffer.from(h, 'base64url').toString('utf8'))) if (typeof w === 'string' && w.length <= 500) bag.add(w); } catch { /* ignore a bad header */ }
}

export class LivemeClient {
  private readonly userAgent: string;

  constructor(private readonly opts: LivemeClientOptions) {
    const pkg = packageInfo();
    this.userAgent = `${pkg.name}/${pkg.version} (+https://liveme.dev)`;
  }

  get apiBase(): string {
    return this.opts.apiBase;
  }

  /** Only to keep it out of what is uploaded (pack/pack.ts). */
  get apiKey(): string {
    return this.opts.apiKey;
  }

  async request<T = unknown>(path: string, options: RequestOptions = {}): Promise<T> {
    const url = this.buildUrl(path, options.query);
    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.opts.apiKey}`,
      Accept: 'application/json',
      'User-Agent': this.userAgent,
      'X-Liveme-Client': this.userAgent.split(' ')[0],   // liveme-mcp/<version>
    };
    const tool = toolContext.getStore();
    if (tool) headers['X-Liveme-Tool'] = tool;
    let body: string | FormData | undefined;
    if (options.form) body = options.form;
    else if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(options.body);
    }
    if (options.idempotent) headers['Idempotency-Key'] = `mcp-${randomUUID()}`;

    const controller = new AbortController();
    const timeoutMs = options.timeoutMs ?? this.opts.timeoutMs ?? 30_000;
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let res: Response;
    try {
      res = await fetch(url, { method: options.method || 'GET', headers, body, signal: controller.signal });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      if (controller.signal.aborted) {
        throw new LivemeApiError(`The request to liveme timed out after ${Math.round(timeoutMs / 1000)} s. Try again.`, 0, 'timeout');
      }
      throw new LivemeApiError(`Could not reach liveme at ${this.opts.apiBase}: ${msg}`, 0, 'network_error');
    } finally {
      clearTimeout(timer);
    }
    collectWarnings(res);
    if (res.status === 204) return { ok: true } as T;
    const parsed = await safeReadJson(res);
    if (!res.ok) throw mapHttpError(res.status, parsed);
    return parsed as T;
  }

  /** GET a file and stream it to `dest` (written to dest.part first, renamed when complete — an interrupted download
   *  never leaves a file that looks finished). Returns the bytes written and the server's file name. */
  async download(path: string, dest: string, timeoutMs = 30 * 60_000): Promise<{ bytes: number; fileName: string | null }> {
    const { createWriteStream } = await import('fs');
    const { rename, unlink } = await import('fs/promises');
    const { Readable } = await import('stream');
    const { pipeline } = await import('stream/promises');
    const headers: Record<string, string> = { Authorization: `Bearer ${this.opts.apiKey}`, 'User-Agent': this.userAgent, 'X-Liveme-Client': this.userAgent.split(' ')[0] };
    const tool = toolContext.getStore();
    if (tool) headers['X-Liveme-Tool'] = tool;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const part = `${dest}.part`;
    try {
      let res: Response;
      try { res = await fetch(this.buildUrl(path), { headers, signal: controller.signal }); }
      catch (err: unknown) { throw new LivemeApiError(`Could not reach liveme at ${this.opts.apiBase}: ${err instanceof Error ? err.message : String(err)}`, 0, 'network_error'); }
      collectWarnings(res);
      if (!res.ok || !res.body) throw mapHttpError(res.status, await safeReadJson(res));
      const cd = res.headers.get('content-disposition') ?? '';
      await pipeline(Readable.fromWeb(res.body as any), createWriteStream(part, { flags: 'wx', mode: 0o600 }));
      const { openSync, readSync, closeSync, statSync } = await import('fs');
      const bytes = statSync(part).size;
      const fd = openSync(part, 'r'); const buf = Buffer.alloc(Math.min(200, bytes));
      try { readSync(fd, buf, 0, buf.length, bytes - buf.length); } finally { closeSync(fd); }
      const tail = buf.toString('utf8');
      if (/\n-- EXPORT FAILED before the end[^\n]*\n?$/.test(tail)) throw new LivemeApiError('The export stopped before the end (the file would be incomplete). Try again.', 0, 'export_failed');
      await rename(part, dest);
      return { bytes, fileName: /filename="([^"]+)"/.exec(cd)?.[1] ?? null };
    } catch (e) {
      await unlink(part).catch(() => undefined);
      if (controller.signal.aborted) throw new LivemeApiError(`The download timed out after ${Math.round(timeoutMs / 60000)} min.`, 0, 'timeout');
      throw e;
    } finally { clearTimeout(timer); }
  }

  private buildUrl(path: string, query?: RequestOptions['query']): string {
    const url = new URL(`${this.opts.apiBase}${path.startsWith('/') ? path : `/${path}`}`);
    for (const [k, v] of Object.entries(query || {})) {
      if (v === undefined || v === null || v === '') continue;
      url.searchParams.set(k, String(v));
    }
    return url.toString();
  }
}

async function safeReadJson(res: Response): Promise<unknown> {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return { message: text.slice(0, 500) };
  }
}
