import assert from 'node:assert/strict';
import test from 'node:test';
import { deleteReviewRecords, preserveReviewShareReferences } from '../../src/lib/atproto/reviewDeletion';

const did = 'did:plc:owner';
const uri = `at://${did}/social.skylog.game.log/log`;
const main = `at://${did}/app.bsky.feed.post/main`;
const reply = `at://${did}/app.bsky.feed.post/stats`;

function mockAgent(value: Record<string, any>, pages: any[] = [], failure?: Error) {
  const writes: any[] = [];
  let page = 0;
  return {
    writes,
    get pageCount() { return page; },
    agent: { com: { atproto: { repo: {
      getRecord: async () => ({ data: { value } }),
      listRecords: async () => ({ data: pages[page++] || { records: [] } }),
      applyWrites: async (input: any) => {
        if (failure) throw failure;
        writes.push(input);
        return { data: {} };
      }
    } } } } as any
  };
}

test('deletion reads stored share references even when the displayed Bluesky link is missing', async () => {
  const mock = mockAgent({ blueskyPostUri: main, blueskyReplyUri: reply });
  assert.deepEqual(await deleteReviewRecords(mock.agent, did, uri), [reply, main, uri]);
  assert.equal(mock.pageCount, 0);
  assert.deepEqual(mock.writes[0], {
    repo: did, writes: [
      { $type: 'com.atproto.repo.applyWrites#delete', collection: 'app.bsky.feed.post', rkey: 'stats' },
      { $type: 'com.atproto.repo.applyWrites#delete', collection: 'app.bsky.feed.post', rkey: 'main' },
      { $type: 'com.atproto.repo.applyWrites#delete', collection: 'social.skylog.game.log', rkey: 'log' }
    ]
  });
});

test('legacy shares find stats replies in paginated PDS records and preserve ordinary comments', async () => {
  const mock = mockAgent({ blueskyPostUri: main }, [
    { records: [{ uri: `at://${did}/app.bsky.feed.post/comment`, value: { text: 'Another thought', reply: { parent: { uri: main } } } }], cursor: 'page2' },
    { records: [{ uri: reply, value: { text: 'Status: Completed\n#skylog', reply: { parent: { uri: main } } } }] }
  ]);
  assert.deepEqual(await deleteReviewRecords(mock.agent, did, uri), [reply, main, uri]);
  assert.equal(mock.pageCount, 2);
});

test('permission or network failures propagate before the UI can report deletion success', async () => {
  const mock = mockAgent({ blueskyPostUri: main, blueskyReplyUri: reply }, [], new Error('Permission denied'));
  await assert.rejects(deleteReviewRecords(mock.agent, did, uri), /Permission denied/);
  assert.equal(mock.writes.length, 0);
});

test('source-read failures stop deletion instead of dropping a hidden share reference', async () => {
  const mock = mockAgent({});
  mock.agent.com.atproto.repo.getRecord = async () => { throw new Error('Offline'); };
  await assert.rejects(deleteReviewRecords(mock.agent, did, uri), /Offline/);
  assert.equal(mock.writes.length, 0);
});

test('cross-account post and reply references never authorize writes', async () => {
  for (const value of [
    { blueskyPostUri: 'at://did:plc:other/app.bsky.feed.post/main' },
    { blueskyPostUri: main, blueskyReplyUri: 'at://did:plc:other/app.bsky.feed.post/reply' }
  ]) {
    const mock = mockAgent(value);
    await assert.rejects(deleteReviewRecords(mock.agent, did, uri), /do not own/);
    assert.equal(mock.writes.length, 0);
  }
});

test('a previously removed source can be retried using the saved references', async () => {
  const mock = mockAgent({});
  mock.agent.com.atproto.repo.getRecord = async () => { throw { error: 'RecordNotFound' }; };
  assert.deepEqual(await deleteReviewRecords(mock.agent, did, uri, { blueskyPostUri: main, blueskyReplyUri: reply }), [reply, main, uri]);
});

test('unshared reviews only delete the Skylog record', async () => {
  const mock = mockAgent({ review: 'Unshared' });
  assert.deepEqual(await deleteReviewRecords(mock.agent, did, uri), [uri]);
  assert.equal(mock.pageCount, 0);
});

test('editing a profile review preserves the authoritative post and reply for subsequent deletion', async () => {
  const source = { review: 'Original', blueskyPostUri: main, blueskyPostCid: 'parent-cid', blueskyReplyUri: reply, blueskyReplyCid: 'reply-cid' };
  const edited = preserveReviewShareReferences(source, { review: 'Edited', rating: 10, blueskyPostUri: undefined });
  assert.equal(edited.review, 'Edited');
  assert.equal(edited.blueskyPostCid, 'parent-cid');
  assert.equal(edited.blueskyReplyCid, 'reply-cid');
  const mock = mockAgent(edited);
  assert.deepEqual(await deleteReviewRecords(mock.agent, did, uri), [reply, main, uri]);
});

test('resharing removes the old posts together while retaining the source log', async () => {
  const mock = mockAgent({ blueskyPostUri: main, blueskyReplyUri: reply });
  assert.deepEqual(await deleteReviewRecords(mock.agent, did, uri, {}, { deleteSource: false }), [reply, main]);
});
