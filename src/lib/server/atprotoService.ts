import { getManagedRecordByUri, markManagedRecordModerationState, upsertManagedRecord } from '$lib/server/managedRecordStore';
import { isPostgresConfigured, queryRows } from '$lib/server/persistence/postgres';
import { deleteDelegatedRepoAuth, upsertDelegatedRepoAuth } from '$lib/server/delegatedRepoAuthStore';
import { HttpError } from './http';
import { isAtprotoRecordOwner } from './ownership';
import { verifyManagedRecordOnPds } from './managedRecordVerification';
import type {
  ValidatedDelegatedSessionInput,
  ValidatedManagedRecordInput
} from './validation';

import { resolveAuthenticatedDid, resolveAuthenticatedDidWithDetails, type ResolveAuthenticatedDidOptions } from './authTokens';
export { resolveAuthenticatedDid, resolveAuthenticatedDidWithDetails } from './authTokens';

export async function validateDelegatedSessionOnPds(accessJwt: string) {
  const res = await fetch('https://bsky.social/xrpc/com.atproto.server.getSession', {
    headers: {
      Authorization: `Bearer ${accessJwt}`,
      Accept: 'application/json'
    }
  });

  if (!res.ok) return null;
  return res.json().catch(() => null);
}

export async function saveDelegatedSession(input: ValidatedDelegatedSessionInput) {
  const validated = await validateDelegatedSessionOnPds(input.accessJwt);
  if (!validated?.did || validated.did !== input.did) {
    throw new HttpError(401, 'Session validation failed');
  }

  return upsertDelegatedRepoAuth({
    did: input.did,
    handle: input.handle,
    pds: 'https://bsky.social',
    session: input.raw,
    status: 'active',
    savedAt: new Date().toISOString()
  });
}

export async function removeDelegatedSession(did: string) {
  await deleteDelegatedRepoAuth(did);
}

export function createManagedRecordService(dependencies = {
  resolveAuth: resolveAuthenticatedDidWithDetails,
  resolveDid: resolveAuthenticatedDid,
  getRecord: getManagedRecordByUri,
  verifyRecord: verifyManagedRecordOnPds,
  saveRecord: upsertManagedRecord,
  markDeleted: markManagedRecordModerationState,
  deleteAppView: async (uri: string, did: string) => {
    if (isPostgresConfigured() && ['social.skylog.game.log', 'social.skylog.review'].includes(uri.split('/')[3])) {
      await queryRows('DELETE FROM game_logs WHERE did = $1 AND rkey = $2', [did, uri.split('/').pop() ?? '']);
    }
  }
}) {
  async function registerManagedAtprotoRecord(
    input: ValidatedManagedRecordInput,
    authHeader: string | null,
    options: ResolveAuthenticatedDidOptions = {}
  ) {
    const authResult = await dependencies.resolveAuth(authHeader, options);
    const authenticatedDid = authResult.did;
    if (!authenticatedDid) {
      throw new HttpError(401, authResult.error || 'Authentication required', {
        details: authResult.details || null
      });
    }

    if (authenticatedDid !== input.repoDid || authenticatedDid !== input.createdByDid) {
      throw new HttpError(403, 'Authenticated DID does not match the managed record owner');
    }

    const expectedUri = `at://${input.repoDid}/${input.collection}/${input.rkey}`;
    if (input.uri !== expectedUri || !isAtprotoRecordOwner(authenticatedDid, input.uri)) {
      throw new HttpError(400, 'Record URI does not match its owner, collection and key');
    }
    const existing = await dependencies.getRecord(input.uri);
    if (existing?.moderationState && existing.moderationState !== 'active') {
      throw new HttpError(403, 'A moderated record cannot be reactivated by its author');
    }

    const { recordValue: verifiedRecordValue, cid: verifiedCid } = await dependencies.verifyRecord(input);

    const now = new Date().toISOString();
    return dependencies.saveRecord({
      uri: input.uri,
      cid: verifiedCid,
      repoDid: input.repoDid,
      collection: input.collection,
      rkey: input.rkey,
      subjectType: input.subjectType,
      createdByDid: input.createdByDid,
      createdByHandle: input.createdByHandle,
      createdVia: 'skylog',
      recordValue: verifiedRecordValue,
      moderationState: 'active',
      createdAt: input.createdAt || now,
      updatedAt: now
    });
  }

  async function deleteManagedAtprotoRecord(uri: string, authHeader: string | null, options: ResolveAuthenticatedDidOptions = {}) {
    const userDid = await dependencies.resolveDid(authHeader, options);
    if (!userDid) {
      throw new HttpError(401, 'Authentication required');
    }

    if (!isAtprotoRecordOwner(userDid, uri)) {
      throw new HttpError(403, 'Forbidden: You do not own this record');
    }

    const recordDid = uri.replace('at://', '').split('/')[0];
    await dependencies.markDeleted(uri, {
      moderationState: 'deleted',
      deletedBy: userDid,
      deletionPath: 'user_request'
    });

    await dependencies.deleteAppView(uri, recordDid);
  }

  return { registerManagedAtprotoRecord, deleteManagedAtprotoRecord };
}

export const { registerManagedAtprotoRecord, deleteManagedAtprotoRecord } = createManagedRecordService();
