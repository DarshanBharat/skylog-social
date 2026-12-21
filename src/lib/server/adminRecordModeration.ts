import { BskyAgent } from '@atproto/api';
import { SKYLOG_COLLECTIONS } from '$lib/atproto/collections';
import { MODERATION_DELETE_PATHS, type ModerationDeletePath, parseAtUri } from '$lib/moderation/atproto';
import { createModerationActionRecord } from '$lib/moderation/store';
import { hideSubject } from '$lib/server/adminModerationStore';
import { removeLobbyByUri } from '$lib/server/adminContentStore';
import {
  getDelegatedRepoAuth,
  noteDelegatedRepoAuthValidation,
  revokeDelegatedRepoAuth,
  upsertDelegatedRepoAuth
} from '$lib/server/delegatedRepoAuthStore';
import {
  getManagedRecordByUri,
  markManagedRecordModerationState,
  type ManagedRecord
} from '$lib/server/managedRecordStore';

function subjectTypeFromCollection(collection: string) {
  if (collection === SKYLOG_COLLECTIONS.review) return 'review' as const;
  if (collection === SKYLOG_COLLECTIONS.gameLog) return 'game_log' as const;
  if (collection === SKYLOG_COLLECTIONS.groupLobby) return 'group' as const;
  if (collection === SKYLOG_COLLECTIONS.groupMessage) return 'group_message' as const;
  if (collection === 'app.bsky.feed.post') return 'bluesky_post' as const;
  return 'user' as const;
}

async function getPublicRecord(repo: string, collection: string, rkey: string, authHeader?: string | null) {
  const params = new URLSearchParams({ repo, collection, rkey });
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (authHeader) headers.Authorization = authHeader;

  const res = await fetch(`https://bsky.social/xrpc/com.atproto.repo.getRecord?${params}`, { headers });
  const data = await res.json().catch(() => null);
  return {
    ok: res.ok,
    status: res.status,
    data
  };
}

async function validateDelegatedSession(agent: BskyAgent, repoDid: string) {
  try {
    const session = await agent.api.com.atproto.server.getSession();
    if (session.data?.did !== repoDid) {
      throw new Error('Delegated repo session DID mismatch');
    }
    return session.data;
  } catch (err: any) {
    throw new Error(err?.message || 'Delegated repo session validation failed');
  }
}

async function executeRemoteDelete(repoDid: string, collection: string, rkey: string) {
  const delegatedAuth = await getDelegatedRepoAuth(repoDid);
  if (!delegatedAuth?.session || delegatedAuth.status !== 'active') {
    throw new Error(`No active delegated repo authorization stored for ${repoDid}`);
  }

  const agent = new BskyAgent({ service: delegatedAuth.pds || 'https://bsky.social' });

  try {
    await agent.resumeSession(delegatedAuth.session as any);
    await validateDelegatedSession(agent, repoDid);
    await noteDelegatedRepoAuthValidation(repoDid, { ok: true, deleteAttempt: true });
    await agent.api.com.atproto.repo.deleteRecord({
      repo: repoDid,
      collection,
      rkey
    });

    if (agent.session) {
      await upsertDelegatedRepoAuth({
        did: delegatedAuth.did,
        handle: delegatedAuth.handle,
        pds: delegatedAuth.pds,
        session: agent.session as any,
        status: 'active',
        savedAt: delegatedAuth.savedAt,
        lastValidatedAt: new Date().toISOString(),
        lastDeleteAttemptAt: delegatedAuth.lastDeleteAttemptAt,
        lastDeleteSuccessAt: new Date().toISOString(),
        lastError: undefined
      });
    }
  } catch (err: any) {
    const message = err?.message || 'Remote repo delete failed';
    await noteDelegatedRepoAuthValidation(repoDid, {
      ok: false,
      error: message,
      deleteAttempt: true
    });

    if (/expired|invalid|auth|session|token/i.test(message)) {
      await revokeDelegatedRepoAuth(repoDid, message);
    }

    throw new Error(message);
  }
}

async function cleanUpLocalMirror(managedRecord: ManagedRecord | null) {
  if (!managedRecord) return;

  if (managedRecord.collection === SKYLOG_COLLECTIONS.groupLobby) {
    await removeLobbyByUri(managedRecord.uri);
  }
}

export interface AdminRecordModerationResult {
  ok: true;
  deletionPath: ModerationDeletePath;
  uri: string;
  repo: string;
  collection: string;
  rkey: string;
  cid: string | null;
}

export async function moderateAdminRecordDeletion(input: {
  uri: string;
  note?: string;
  adminHandle: string;
  authHeader?: string | null;
}): Promise<AdminRecordModerationResult> {
  const parsed = parseAtUri(input.uri);
  if (!parsed) {
    throw new Error('A valid at:// URI is required');
  }

  const recordLookup = await getPublicRecord(
    parsed.repo,
    parsed.collection,
    parsed.rkey,
    input.authHeader
  );
  const managedRecord = await getManagedRecordByUri(input.uri);
  const delegatedAuth = managedRecord ? await getDelegatedRepoAuth(parsed.repo) : null;
  const deletionPath =
    managedRecord && delegatedAuth?.status === 'active'
      ? MODERATION_DELETE_PATHS.REMOTE_RECORD_DELETION
      : MODERATION_DELETE_PATHS.LOCAL_VISIBILITY_SUPPRESSION;

  if (deletionPath === MODERATION_DELETE_PATHS.REMOTE_RECORD_DELETION) {
    try {
      await executeRemoteDelete(parsed.repo, parsed.collection, parsed.rkey);

      // Attempt to delete associated share card if it exists
      const value: any = recordLookup.data?.value;
      if (value) {
        const blueskyPostUri = value.blueskyPostUri || value.postUri;
        let postRkey = '';
        if (typeof blueskyPostUri === 'string') {
          if (blueskyPostUri.startsWith('at://')) {
            const postParts = blueskyPostUri.replace('at://', '').split('/');
            if (postParts.length >= 3) {
              postRkey = postParts[2].split('?')[0].replace(/\/$/, '');
            }
          } else if (blueskyPostUri.includes('/post/')) {
            const postParts = blueskyPostUri.split('/post/');
            if (postParts.length >= 2) {
              postRkey = postParts[1].split('?')[0].replace(/\/$/, '');
            }
          }
        }
        if (postRkey) {
          try {
            await executeRemoteDelete(parsed.repo, 'app.bsky.feed.post', postRkey);
          } catch (shareCardErr) {
            console.warn('Failed to delete associated share card during admin moderation:', shareCardErr);
          }
        }
      }

      await markManagedRecordModerationState(input.uri, {
        moderationState: 'deleted',
        deletedBy: input.adminHandle,
        deletionPath
      });
      await hideSubject({
        subjectType: 'post',
        subjectId: input.uri,
        note: input.note || 'Hidden after remote record deletion',
        hiddenBy: input.adminHandle
      });
      await cleanUpLocalMirror(managedRecord);
    } catch (err: any) {
      await markManagedRecordModerationState(input.uri, {
        moderationState: 'active',
        deletedBy: input.adminHandle,
        deletionPath,
        deletionError: err?.message || 'Remote delete failed'
      });
      throw err;
    }
  } else {
    await hideSubject({
      subjectType: 'post',
      subjectId: input.uri,
      note: input.note,
      hiddenBy: input.adminHandle
    });
    if (managedRecord) {
      await markManagedRecordModerationState(input.uri, {
        moderationState: 'suppressed',
        deletedBy: input.adminHandle,
        deletionPath
      });
    }
  }

  await createModerationActionRecord({
    subjectType: subjectTypeFromCollection(parsed.collection),
    subjectId: input.uri,
    action: 'hide',
    labels: [],
    moderatorDid: input.adminHandle,
    notes: input.note || deletionPath,
    metadata: {
      deletionPath,
      repo: parsed.repo,
      collection: parsed.collection,
      rkey: parsed.rkey,
      cid: recordLookup.data?.cid || managedRecord?.cid || null,
      managedBySkyLog: Boolean(managedRecord),
      delegatedRepoAuthAvailable: Boolean(delegatedAuth?.status === 'active')
    }
  });

  return {
    ok: true,
    deletionPath,
    uri: input.uri,
    repo: parsed.repo,
    collection: parsed.collection,
    rkey: parsed.rkey,
    cid: recordLookup.data?.cid || managedRecord?.cid || null
  };
}
