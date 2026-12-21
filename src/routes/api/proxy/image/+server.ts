import type { RequestHandler } from '@sveltejs/kit';
import { HttpError, readLimitedArrayBuffer, toErrorResponse } from '$lib/server/http';
import { getIgdbImageUrl } from '$lib/urlSecurity';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const IMAGE_FETCH_TIMEOUT_MS = 8000;

function validateImageUrl(rawUrl: string) {
  const safeUrl = getIgdbImageUrl(rawUrl);
  if (!safeUrl) {
    throw new HttpError(400, 'Invalid image domain');
  }

  return new URL(safeUrl);
}

async function fetchImageWithTimeout(imageUrl: URL) {
  return fetch(imageUrl, { signal: AbortSignal.timeout(IMAGE_FETCH_TIMEOUT_MS), redirect: 'error' });
}

async function readImageBody(imgRes: Response) {
  const contentLength = Number(imgRes.headers.get('content-length') || '');
  if (Number.isFinite(contentLength) && contentLength > MAX_IMAGE_BYTES) {
    throw new HttpError(502, 'Image is too large');
  }

  try { return await readLimitedArrayBuffer(imgRes, MAX_IMAGE_BYTES); }
  catch { throw new HttpError(502, 'Image could not be read within the size and time limits'); }
}

export const GET: RequestHandler = async ({ url }) => {
  try {
    const rawImageUrl = url.searchParams.get('url') || '';
    if (!rawImageUrl) {
      throw new HttpError(400, 'Missing url parameter');
    }

    const imageUrl = validateImageUrl(rawImageUrl);
    const imgRes = await fetchImageWithTimeout(imageUrl);
    if (!imgRes.ok) {
      throw new HttpError(502, 'Failed to fetch image');
    }

    const contentType = imgRes.headers.get('content-type') || '';
    if (!/^image\/(jpeg|png|webp|gif|avif)(?:;|$)/i.test(contentType)) {
      await imgRes.body?.cancel();
      throw new HttpError(502, 'Upstream response is not an image');
    }

    const buffer = await readImageBody(imgRes);

    return new Response(buffer, {
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=86400, immutable'
      }
    });
  } catch (err) {
    return toErrorResponse(err, 'Image proxy failed');
  }
};
