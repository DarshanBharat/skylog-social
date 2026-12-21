import { error, type RequestHandler } from '@sveltejs/kit';
import { isPrimaryAdminUser, requirePrimaryAdminAccess } from '$lib/server/adminAuth';
import { auditEvent } from '$lib/server/auditService';
import { removeDelegatedSession, saveDelegatedSession } from '$lib/server/atprotoService';
import { jsonOk, readJsonBody, toErrorResponse } from '$lib/server/http';
import {
  parseDelegatedSessionDeletePayload,
  parseDelegatedSessionPayload
} from '$lib/server/validation';

export const POST: RequestHandler = async (event) => {
  try {
    const payload = parseDelegatedSessionPayload(await readJsonBody(event.request));
    const user = event.locals.user;
    if (!user || user.authenticated !== true) {
      throw error(401, 'Authentication required');
    }

    if (user.did !== payload.did && !isPrimaryAdminUser(user)) {
      throw error(403, 'Forbidden: Cannot create delegated session for another user');
    }

    const record = await saveDelegatedSession(payload);
    await auditEvent(event, {
      eventType: 'delegated_session_saved',
      subjectType: 'user',
      subjectId: payload.did,
      payload: { delegatedHandle: payload.handle }
    });
    
    // Don't return raw session credentials/tokens in API responses
    const sanitizedRecord = {
      did: record.did,
      handle: record.handle,
      pds: record.pds,
      status: record.status,
      savedAt: record.savedAt
    };
    
    return jsonOk({ record: sanitizedRecord });
  } catch (err) {
    return toErrorResponse(err);
  }
};

export const DELETE: RequestHandler = async (event) => {
  try {
    const did = parseDelegatedSessionDeletePayload(await readJsonBody(event.request));
    if (event.locals.user?.did !== did) {
      requirePrimaryAdminAccess(event);
    }
    await removeDelegatedSession(did);
    await auditEvent(event, {
      eventType: 'delegated_session_deleted',
      subjectType: 'user',
      subjectId: did
    });
    return jsonOk({ ok: true });
  } catch (err) {
    return toErrorResponse(err);
  }
};
