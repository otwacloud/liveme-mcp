export class LivemeApiError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) {
    super(message);
    this.name = 'LivemeApiError';
  }
}

function serverMessage(body: unknown): string | undefined {
  if (body && typeof body === 'object') {
    const b = body as Record<string, unknown>;
    // liveme's own sentence for this error (what happened + what to do), with its stable code for reference
    if (typeof b.detail === 'string' && b.detail) return typeof b.code === 'string' && b.code ? `${b.detail} (${b.code})` : b.detail;
    const m = b.message ?? b.error;
    if (Array.isArray(m)) return m.map(String).join('; ');
    if (typeof m === 'string' && m) return m;
  }
  return undefined;
}

/** Turn an HTTP failure into a sentence the AI can act on. */
export function mapHttpError(status: number, body: unknown): LivemeApiError {
  const msg = serverMessage(body);
  switch (status) {
    case 400: return new LivemeApiError(msg || 'The request was not accepted (400). Check the arguments.', status, 'bad_request');
    case 401: return new LivemeApiError(
      `${msg ? `${msg} ` : ''}The liveme API key was rejected (401). Run \`npx -y liveme-mcp login\` with a new connect code from the client area.`, status, 'unauthorized');
    case 403: return new LivemeApiError(msg || 'Not allowed (403). The account email may need verifying in the client area first.', status, 'forbidden');
    case 404: return new LivemeApiError(msg || 'Not found (404).', status, 'not_found');
    case 409: return new LivemeApiError(msg || 'Conflict (409).', status, 'conflict');
    case 413: return new LivemeApiError(msg || 'The upload is larger than the space left on the account (413).', status, 'too_large');
    case 429: return new LivemeApiError(msg || 'Too many requests (429). Wait a minute and try again.', status, 'rate_limited');
    default:
      if (status >= 500) return new LivemeApiError(`liveme had a problem (${status}). Try again shortly.`, status, 'server_error');
      return new LivemeApiError(msg || `Request failed (${status}).`, status);
  }
}
