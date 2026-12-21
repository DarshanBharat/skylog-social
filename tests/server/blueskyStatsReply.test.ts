import assert from 'node:assert/strict';
import test from 'node:test';
import { AppBskyFeedPost } from '@atproto/api';
import { buildBlueskyStatsReply, buildBlueskyPostText } from '../../src/lib/blueskyPostText';

const gameUrl = 'https://skylog.social/profile/owner.bsky.social/entry/at%3A%2F%2Fdid%3Aplc%3Aowner%2Fsocial.skylog.game.log%2Flog';
const cid = 'bafyreiey6grjd75aiodijouktzkt3gbcpacalncsxgmzoow42fkxnbzsg4';

test('stats replies include a clickable review link and a link card without a thumbnail', () => {
  const reply = buildBlueskyStatsReply({ status: 'completed', gameTitle: 'A Game', rating: 9, hoursPlayed: 0, platform: 'PC', recommended: false, gameUrl });
  assert.match(reply.text, /Rating: 4.5\/5/);
  assert.match(reply.text, /Time Played: 0 hrs/);
  assert.match(reply.text, /Recommended: No/);
  assert.equal(reply.embed.external.uri, gameUrl);
  assert.equal('thumb' in reply.embed.external, false);
  const link = reply.facets[0];
  const bytes = new TextEncoder().encode(reply.text);
  assert.equal(new TextDecoder().decode(bytes.slice(link.index.byteStart, link.index.byteEnd)), 'Full review on Skylog');
  const feature = link.features[0];
  assert.equal(feature.$type, 'app.bsky.richtext.facet#link');
  assert.equal('uri' in feature && feature.uri, gameUrl);
});

test('all optional stats and long Unicode titles produce a valid Bluesky reply within the limit', () => {
  const reply = buildBlueskyStatsReply({
    status: 'completed', gameTitle: '🎮 家族 👨‍👩‍👧‍👦 '.repeat(100),
    rating: 10, hoursPlayed: 99999, platform: 'Long platform name '.repeat(30),
    recommended: true, difficulty: 'Extremely hard '.repeat(30), wouldReplay: true,
    mood: 'A very long mood '.repeat(30), startDate: '2026-01-01', endDate: '2026-10-02',
    review: 'A review '.repeat(200), gameUrl
  });
  assert.ok(reply.text.length <= 300);
  assert.ok(new TextEncoder().encode(reply.text).length <= 3000);
  assert.match(reply.text, /Full review on Skylog\n#skylog$/);
  const result = AppBskyFeedPost.validateRecord({
    $type: 'app.bsky.feed.post', ...reply, createdAt: '2026-10-02T12:00:00.000Z',
    reply: { root: { uri: 'at://did:plc:owner/app.bsky.feed.post/main', cid }, parent: { uri: 'at://did:plc:owner/app.bsky.feed.post/main', cid } }
  });
  assert.equal(result.success, true, JSON.stringify(result));
  const bytes = new TextEncoder().encode(reply.text);
  for (const facet of reply.facets) {
    const label = new TextDecoder().decode(bytes.slice(facet.index.byteStart, facet.index.byteEnd));
    assert.ok(['Full review on Skylog', '#skylog'].includes(label));
  }
});

test('truncating a review preserves combined emoji at the character boundary', () => {
  const text = buildBlueskyPostText({ status: 'playing', gameTitle: 'Game', review: 'a'.repeat(296) + '👨‍👩‍👧‍👦'.repeat(20) });
  assert.ok(text.length <= 300);
  assert.equal(text, 'a'.repeat(296) + '...');
});
