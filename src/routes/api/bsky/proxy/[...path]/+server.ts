import type { RequestHandler } from '@sveltejs/kit';
import { HttpError, readLimitedArrayBuffer, toErrorResponse } from '$lib/server/http';

const MAX_PROXY_REQUEST_BYTES = 2 * 1024 * 1024;
const MAX_PROXY_RESPONSE_BYTES = 5 * 1024 * 1024;
const ALLOWED_METHODS = new Set(['GET', 'POST']);
const ALLOWED_REQUEST_HEADERS = new Set([
  'accept',
  'authorization',
  'content-type',
  'dpop',
  'atproto-accept-labelers'
]);

async function readResponseBody(res: Response) {
  const contentLength = Number(res.headers.get('content-length') || '');
  if (Number.isFinite(contentLength) && contentLength > MAX_PROXY_RESPONSE_BYTES) {
    throw new HttpError(502, 'Upstream response is too large');
  }

  try { return await readLimitedArrayBuffer(res, MAX_PROXY_RESPONSE_BYTES); }
  catch { throw new HttpError(502, 'Upstream response exceeded size or time limits'); }
}

const proxyRequest: RequestHandler = async ({ params, request, url }) => {
  try {
    if (!ALLOWED_METHODS.has(request.method)) {
      throw new HttpError(405, 'Method not allowed');
    }

    const path = params.path;
    if (!path) {
      throw new HttpError(404, 'Not found');
    }

    const parts = path.split('/');
    const type = parts[0]; // 'public' or 'authenticated'
    const rest = parts.slice(1).join('/');

    if (type !== 'public' && type !== 'authenticated') {
      throw new HttpError(400, 'Invalid proxy type');
    }

    if (!/^xrpc\/[a-zA-Z][a-zA-Z0-9-]*(?:\.[a-zA-Z][a-zA-Z0-9-]*){2,}$/.test(rest)) {
      throw new HttpError(400, 'Only XRPC proxy paths are allowed');
    }

    const targetHost = type === 'authenticated' ? 'https://bsky.social' : 'https://public.api.bsky.app';
    const targetUrl = new URL(`${targetHost}/${rest}`);

    for (const [key, value] of url.searchParams.entries()) {
      targetUrl.searchParams.append(key, value);
    }

    const headers = new Headers();
    for (const [key, value] of request.headers.entries()) {
      const normalized = key.toLowerCase();
      if (ALLOWED_REQUEST_HEADERS.has(normalized)) {
        headers.set(normalized, value);
      }
    }

    const body = request.method === 'POST'
      ? await readLimitedArrayBuffer(request, MAX_PROXY_REQUEST_BYTES)
      : undefined;

    const res = await fetch(targetUrl.toString(), {
      method: request.method,
      headers,
      body,
      redirect: 'error',
      signal: AbortSignal.timeout(10000)
    });

    // Prepare response headers
    const resHeaders = new Headers();
    for (const [key, value] of res.headers.entries()) {
      const k = key.toLowerCase();
      if (['content-encoding', 'content-length', 'set-cookie', 'transfer-encoding', 'connection', 'keep-alive'].includes(k)) {
        continue;
      }
      resHeaders.set(key, value);
    }

    const resBody = await readResponseBody(res);
    if (headers.has('authorization')) resHeaders.set('Cache-Control', 'private, no-store');
    resHeaders.set('Content-Type', 'application/json');

    return new Response([204, 205, 304].includes(res.status) ? null : resBody, {
      status: res.status,
      headers: resHeaders
    });
  } catch (err) {
    return toErrorResponse(err, 'Proxy failed');
  }
};

export const GET = proxyRequest;
export const POST = proxyRequest;
