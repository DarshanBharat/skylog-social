import crypto from 'node:crypto';
import type { RequestEvent } from '@sveltejs/kit';
import { createModerationAuditEntry } from '$lib/moderation/store';
import type { ModerationAuditEntry } from '$lib/moderation/types';

type AuditInput = {
  eventType: ModerationAuditEntry['eventType'];
  subjectType?: string;
  subjectId?: string;
  payload?: Record<string, unknown>;
};

function hashValue(value: string) {
  return crypto.createHash('sha256').update(value).digest('hex').slice(0, 24);
}

export async function auditEvent(event: RequestEvent, input: AuditInput) {
  let ipHash: string | undefined;
  try {
    const ip = event.getClientAddress();
    ipHash = ip ? hashValue(ip) : undefined;
  } catch {
    ipHash = undefined;
  }

  const user = event.locals.user;

  try {
    await createModerationAuditEntry({
      eventType: input.eventType,
      subjectType: input.subjectType,
      subjectId: input.subjectId,
      payload: {
        ...(input.payload || {}),
        actorDid: user?.did,
        actorHandle: user?.handle,
        ipHash,
        userAgent: event.request.headers.get('user-agent')?.slice(0, 200)
      }
    });
  } catch (error) {
    console.warn('[audit] failed to record audit event', error);
  }
}
