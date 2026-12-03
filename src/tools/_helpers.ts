import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { LivemeApiError } from '../client/errors';
import { PackError } from '../pack/pack';

export function jsonResult(value: unknown): CallToolResult {
  return { content: [{ type: 'text', text: JSON.stringify(value, null, 2) }] };
}

export function textResult(text: string): CallToolResult {
  return { content: [{ type: 'text', text }] };
}

/** Any throw becomes an error result the model can read, instead of breaking the transport. */
export function safeHandler<TArgs>(fn: (args: TArgs) => Promise<CallToolResult>): (args: TArgs) => Promise<CallToolResult> {
  return async (args: TArgs) => {
    try {
      return await fn(args);
    } catch (err: unknown) {
      const message = err instanceof LivemeApiError || err instanceof PackError || err instanceof Error ? err.message : String(err);
      return { isError: true, content: [{ type: 'text', text: message }] };
    }
  };
}

/** Same shape as the server's release ids (liveme-deploy validates `^[a-z0-9]{6,32}$`). */
export const DEPLOY_ID = /^[a-z0-9]{6,32}$/;
