import { isHttpError, json } from '@sveltejs/kit';
import { dev } from '$app/environment';

const DEFAULT_JSON_BODY_LIMIT_BYTES = 64 * 1024;
const isDev = dev && process.env.NODE_ENV !== 'production';

export class HttpError extends Error {
  status: number;
  body: Record<string, unknown>;

  constructor(status: number, message: string, body: Record<string, unknown> = {}) {
    super(message);
    this.status = status;
    this.body = { error: message, ...body };
  }
}

function getContentLength(request: Request | Response) {
  const raw = request.headers.get('content-length');
  if (!raw) return null;

  const value = Number(raw);
  return Number.isFinite(value) && value >= 0 ? value : null;
}

function chunkToUint8Array(chunk: unknown) {
  if (chunk instanceof Uint8Array) return chunk;
  if (chunk instanceof ArrayBuffer) return new Uint8Array(chunk);
  if (ArrayBuffer.isView(chunk)) {
    return new Uint8Array(chunk.buffer, chunk.byteOffset, chunk.byteLength);
  }
  return new TextEncoder().encode(String(chunk));
}

export async function readLimitedArrayBuffer(
  request: Request | Response,
  maxBytes = DEFAULT_JSON_BODY_LIMIT_BYTES
) {
  const contentLength = getContentLength(request);
  if (contentLength !== null && contentLength > maxBytes) {
    await request.body?.cancel().catch(() => {});
    throw new HttpError(413, 'Request body is too large');
  }

  if (!request.body) {
    return new ArrayBuffer(0);
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      const chunk = chunkToUint8Array(value);
      received += chunk.byteLength;
      if (received > maxBytes) {
        await reader.cancel().catch(() => {});
        throw new HttpError(413, 'Request body is too large');
      }
      chunks.push(chunk);
    }
  } finally {
    reader.releaseLock();
  }

  const body = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return body.buffer;
}

export async function readLimitedText(request: Request, maxBytes = DEFAULT_JSON_BODY_LIMIT_BYTES) {
  const buffer = await readLimitedArrayBuffer(request, maxBytes);
  return new TextDecoder().decode(buffer);
}

export async function readJsonBody(request: Request, maxBytes = DEFAULT_JSON_BODY_LIMIT_BYTES) {
  const text = await readLimitedText(request, maxBytes);
  if (!text.trim()) return null;

  try {
    return JSON.parse(text);
  } catch {
    throw new HttpError(400, 'Invalid JSON body');
  }
}

export function jsonOk(data: Record<string, unknown>, status = 200) {
  return json(data, { status });
}

export function toErrorResponse(error: unknown, fallback = 'Internal server error') {
  if (error instanceof HttpError) {
    console.warn(`[HTTP ${error.status}] ${error.message}`, error.body);
    return json(error.body, { status: error.status });
  }

  if (isHttpError(error)) {
    const message = typeof error.body?.message === 'string' ? error.body.message : fallback;
    return json({ error: message }, { status: error.status });
  }

  console.error('[Internal server error]', error);
  const message = isDev && error instanceof Error ? error.message : fallback;
  return json({ error: message || fallback }, { status: 500 });
}
