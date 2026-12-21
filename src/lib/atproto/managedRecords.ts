import { auth } from '$lib/atproto/auth.svelte';
import { deleteReviewRecords } from './reviewDeletion';

export async function deleteManagedGameLog(uri: string, fallback: Record<string, any> = {}) {
  await auth.restorePromise;
  if (!auth.user?.did || !(await auth.ensureWritableSession())) {
    throw new Error('Please sign in again before deleting reviews.');
  }
  const token = await auth.getServiceAuthToken();
  if (!token) throw new Error('Please sign in again to sync review deletion with Skylog.');
  const deletedUris = await deleteReviewRecords(auth.agent, auth.user.did, uri, fallback);
  // Keep the review visible and retryable if app-view synchronization fails.
  try {
    for (const deletedUri of deletedUris) {
      const response = await fetch(`/api/atproto/managed-records?uri=${encodeURIComponent(deletedUri)}`, {
        method: 'DELETE', headers: { Authorization: `Bearer ${token}` }
      });
      if (!response.ok) throw new Error('Skylog synchronization failed');
    }
  } catch {
    throw new Error('Deleted on Bluesky, but Skylog could not sync. Please try deleting again.');
  }
}

function parseAtUri(uri: string) {
  if (!uri.startsWith('at://')) return null;
  const [repoDid, collection, rkey] = uri.replace('at://', '').split('/');
  if (!repoDid || !collection || !rkey) return null;
  return { repoDid, collection, rkey };
}

export async function registerManagedAtprotoRecord(input: {
  uri: string;
  cid?: string;
  subjectType: 'game_log' | 'review' | 'group' | 'group_message' | 'bluesky_post' | 'user';
  recordValue?: Record<string, unknown>;
  createdAt?: string;
}) {
  const parsed = parseAtUri(input.uri);
  if (!parsed || !auth.user?.did) return false;

  try {
    const serviceAuthToken = await auth.getServiceAuthToken();
    if (!serviceAuthToken) {
      console.warn('Failed to register managed ATProto record: service auth token unavailable');
      return false;
    }

    const res = await fetch('/api/atproto/managed-records', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${serviceAuthToken}`
      },
      body: JSON.stringify({
        uri: input.uri,
        cid: input.cid,
        repoDid: parsed.repoDid,
        collection: parsed.collection,
        rkey: parsed.rkey,
        subjectType: input.subjectType,
        createdByDid: auth.user.did,
        createdByHandle: auth.user.handle,
        recordValue: input.recordValue,
        createdAt: input.createdAt
      })
    });
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      console.warn('Failed to register managed ATProto record:', errBody.error || res.statusText);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('Failed to register managed ATProto record:', err);
    return false;
  }
}
