import type { RequestHandler } from '@sveltejs/kit';
import {
  deleteManagedAtprotoRecord,
  registerManagedAtprotoRecord
} from '$lib/server/atprotoService';
import { jsonOk, readJsonBody, toErrorResponse } from '$lib/server/http';
import {
  parseManagedRecordDeleteUri,
  parseManagedRecordPayload
} from '$lib/server/validation';

export const POST: RequestHandler = async ({ request, url }) => {
  try {
    const record = await registerManagedAtprotoRecord(
      parseManagedRecordPayload(await readJsonBody(request)),
      request.headers.get('Authorization'),
      { serviceAudiences: [`did:web:${url.hostname}`] }
    );
    return jsonOk({ record });
  } catch (error) {
    return toErrorResponse(error);
  }
};

export const DELETE: RequestHandler = async ({ url, request }) => {
  try {
    await deleteManagedAtprotoRecord(
      parseManagedRecordDeleteUri(url.searchParams.get('uri')),
      request.headers.get('Authorization'),
      { serviceAudiences: [`did:web:${url.hostname}`] }
    );
    return jsonOk({ success: true });
  } catch (error) {
    return toErrorResponse(error);
  }
};
