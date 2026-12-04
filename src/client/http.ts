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

export class LivemeClient {
  private readonly userAgent: string;

  constructor(private readonly opts: LivemeClientOptions) {
    const pkg = packageInfo();
    this.userAgent = `${pkg.name}/${pkg.version} (+https://liveme.cloud)`;
  }

  get apiBase(): string {
    return this.opts.apiBase;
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
    if (res.status === 204) return { ok: true } as T;
    const parsed = await safeReadJson(res);
    if (!res.ok) throw mapHttpError(res.status, parsed);
    return parsed as T;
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
