import type { RequestHandler } from '@sveltejs/kit';
import { readJsonBody, toErrorResponse } from '$lib/server/http';

const MAX_CSP_REPORT_BYTES = 16 * 1024;

export const POST: RequestHandler = async ({ request }) => {
  try {
    const report = await readJsonBody(request, MAX_CSP_REPORT_BYTES);
    console.warn('[csp-report]', report);
    return new Response(null, { status: 204 });
  } catch (error) {
    return toErrorResponse(error, 'Invalid CSP report');
  }
};
