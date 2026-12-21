import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveSkylogRecordPostUrl } from '../../src/lib/atproto/blueskyPostLinks';

const uri = 'at://did:plc:example/app.bsky.feed.post/previous-post';

test('existing Skylog records expose their saved live Bluesky share', async () => {
  const fetcher = (async (url: any) => {
    assert.equal(new URL(url).searchParams.get('uris'), uri);
    return Response.json({ posts: [{ uri, author: { handle: 'current.bsky.social' } }] });
  }) as typeof fetch;
  assert.equal(await resolveSkylogRecordPostUrl({ blueskyPostUri: uri }, 'old.bsky.social', fetcher),
    'https://bsky.app/profile/current.bsky.social/post/previous-post');
});

test('unshared and invalid records never request or invent a Bluesky link', async () => {
  const fetcher = (async () => { throw new Error('Unexpected fetch'); }) as typeof fetch;
  for (const blueskyPostUri of [undefined, 42, 'https://example.com', 'at://did:plc:example/social.skylog.game.log/log']) {
    assert.equal(await resolveSkylogRecordPostUrl({ blueskyPostUri }, 'example.bsky.social', fetcher), undefined);
  }
});

test('deleted shares and unavailable Bluesky do not break the Skylog entry', async () => {
  for (const fetcher of [
    async () => Response.json({ posts: [] }),
    async () => new Response(null, { status: 503 }),
    async () => { throw new Error('Offline'); }
  ]) {
    assert.equal(await resolveSkylogRecordPostUrl({ blueskyPostUri: uri }, 'example.bsky.social', fetcher as typeof fetch), undefined);
  }
});
