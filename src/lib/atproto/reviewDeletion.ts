import type { Agent } from '@atproto/api';
import { SKYLOG_COLLECTIONS } from './collections';

const POST_COLLECTION = 'app.bsky.feed.post';

export function preserveReviewShareReferences<T extends Record<string, any>>(source: Record<string, any>, changes: T) {
  return {
    ...source, ...changes,
    blueskyPostUri: source.blueskyPostUri,
    blueskyPostCid: source.blueskyPostCid,
    blueskyReplyUri: source.blueskyReplyUri,
    blueskyReplyCid: source.blueskyReplyCid
  };
}

function parseOwnedUri(uri: string, did: string) {
  const match = /^at:\/\/([^/]+)\/([^/]+)\/([^/?#]+)$/.exec(uri);
  if (!match || match[1] !== did) throw new Error('You do not own this record');
  return { collection: match[2], rkey: match[3] };
}

function postUri(value: unknown, did: string) {
  if (typeof value !== 'string' || !value) return undefined;
  if (value.startsWith('at://')) {
    if (parseOwnedUri(value, did).collection !== POST_COLLECTION) throw new Error('Invalid Bluesky post record');
    return value;
  }
  const url = new URL(value);
  const match = /^\/profile\/[^/]+\/post\/([^/]+)\/?$/.exec(url.pathname);
  if (url.hostname !== 'bsky.app' || !match) throw new Error('Invalid Bluesky post link');
  return `at://${did}/${POST_COLLECTION}/${match[1]}`;
}

function isRecordMissing(error: unknown) {
  return Boolean(error && typeof error === 'object' && 'error' in error && error.error === 'RecordNotFound');
}

function isStatsReply(value: any, mainUri: string, logUri: string) {
  if (value?.reply?.parent?.uri !== mainUri) return false;
  const text = typeof value.text === 'string' ? value.text : '';
  const link = value.embed?.external?.uri;
  const linksToLog = typeof link === 'string' && link.includes(`/entry/${encodeURIComponent(logUri)}`);
  return linksToLog || (text.includes('Status:') && /#skylog\b/i.test(text));
}

export async function deleteReviewRecords(
  agent: Pick<Agent, 'com'>,
  did: string,
  uri: string,
  fallback: Record<string, any> = {},
  options: { deleteSource?: boolean } = {}
) {
  const log = parseOwnedUri(uri, did);
  if (![SKYLOG_COLLECTIONS.gameLog, SKYLOG_COLLECTIONS.review, POST_COLLECTION].includes(log.collection)) {
    throw new Error('Invalid review collection');
  }
  let value = fallback;
  try {
    // Display links can disappear while Bluesky indexes a post. Read the saved
    // references from the user's PDS before removing the source record.
    const source = await agent.com.atproto.repo.getRecord({ repo: did, ...log });
    value = { ...fallback, ...(source.data.value as Record<string, unknown>) };
  } catch (error) {
    if (!isRecordMissing(error)) throw error;
  }
  const mainUri = log.collection === POST_COLLECTION
    ? uri
    : postUri(value.blueskyPostUri || value.postUri, did);
  const replyUri = postUri(value.blueskyReplyUri, did);
  const uris = new Set<string>();
  if (replyUri) uris.add(replyUri);

  if (mainUri && !replyUri) {
    // Older logs did not save their reply URI. Read the user's own repository,
    // avoiding incomplete AppView threads and other people's replies.
    let cursor: string | undefined;
    let complete = false;
    for (let page = 0; page < 100; page += 1) {
      const posts = await agent.com.atproto.repo.listRecords({ repo: did, collection: POST_COLLECTION, limit: 100, cursor });
      for (const item of posts.data.records) {
        if (isStatsReply(item.value, mainUri, uri)) {
          const parsed = parseOwnedUri(item.uri, did);
          if (parsed.collection === POST_COLLECTION) uris.add(item.uri);
        }
      }
      cursor = posts.data.cursor;
      if (!cursor || uris.size > 0) { complete = true; break; }
    }
    if (!complete) throw new Error('Could not finish finding the Bluesky stats reply. Please try again.');
  }
  if (mainUri) uris.add(mainUri);
  if (options.deleteSource !== false) uris.add(uri);
  if (uris.size === 0) return [];
  // One PDS transaction: any permission or network failure leaves the review
  // intact instead of claiming success with a Bluesky post still present.
  await agent.com.atproto.repo.applyWrites({
    repo: did,
    writes: [...uris].map((recordUri) => ({
      $type: 'com.atproto.repo.applyWrites#delete' as const,
      ...parseOwnedUri(recordUri, did)
    }))
  });
  return [...uris];
}
