import { SKYLOG_COLLECTIONS } from '$lib/atproto/collections';

export const MODERATION_DELETE_PATHS = {
  LOCAL_VISIBILITY_SUPPRESSION: 'LOCAL_VISIBILITY_SUPPRESSION',
  REMOTE_RECORD_DELETION: 'REMOTE_RECORD_DELETION'
} as const;

export type ModerationDeletePath =
  (typeof MODERATION_DELETE_PATHS)[keyof typeof MODERATION_DELETE_PATHS];

export function parseAtUri(uri: string) {
  if (!uri.startsWith('at://')) return null;
  const [repo, collection, rkey] = uri.replace('at://', '').split('/');
  if (!repo || !collection || !rkey) return null;
  return { repo, collection, rkey };
}

export function isSkylogManagedCollection(collection: string) {
  const managedCollections = [
    SKYLOG_COLLECTIONS.gameLog,
    SKYLOG_COLLECTIONS.review,
    SKYLOG_COLLECTIONS.groupLobby,
    SKYLOG_COLLECTIONS.groupMessage,
    SKYLOG_COLLECTIONS.report,
    SKYLOG_COLLECTIONS.appeal
  ] as string[];

  return managedCollections.includes(collection);
}

export function isSkylogManagedBlueskyPost(recordValue: any, origin: string) {
  const text = String(recordValue?.text || '');
  const embedUri = String(recordValue?.embed?.external?.uri || '');

  return (
    text.includes('#skylog') ||
    embedUri.startsWith(`${origin}/games/`) ||
    /^https:\/\/skylog\.social\/profile\/[^/]+\/entry\//.test(embedUri) ||
    embedUri.startsWith(`${origin}/profile/`) && embedUri.includes('/entry/')
  );
}

export function canRemoteDeleteAtprotoRecord(params: {
  uri: string;
  viewerDid?: string | null;
  recordValue?: any;
  origin: string;
}) {
  const parsed = parseAtUri(params.uri);
  if (!parsed || !params.viewerDid) return false;
  if (parsed.repo !== params.viewerDid) return false;

  if (isSkylogManagedCollection(parsed.collection)) return true;

  if (parsed.collection === 'app.bsky.feed.post') {
    return isSkylogManagedBlueskyPost(params.recordValue, params.origin);
  }

  return false;
}
