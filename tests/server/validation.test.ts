import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseGroupChatMessagePayload, parseManagedRecordPayload, parseReportPayload } from '../../src/lib/server/validation';
import { isAtprotoRecordOwner } from '../../src/lib/server/ownership';
import { getIgdbImageUrl, sanitizeWebUrl } from '../../src/lib/urlSecurity';

test('empty and oversized messages and invalid report categories are rejected', () => {
  for (const input of [null, [], {}, { id: 'id', text: ' ' }, { id: 'id', text: 'a'.repeat(2001) }]) assert.throws(() => parseGroupChatMessagePayload(input));
  assert.throws(() => parseReportPayload({ subjectType: 'user', subjectId: 'id', reason: 'invalid' }));
});
test('record ownership requires a complete canonical AT URI', () => {
  const did = 'did:plc:owner';
  assert.equal(isAtprotoRecordOwner(did, `at://${did}/social.skylog.game.log/key`), true);
  for (const uri of [`${did}/social.skylog.game.log/key`, `at://${did}/collection/../key`, 'at://did:plc:other/collection/key']) assert.equal(isAtprotoRecordOwner(did, uri), false);
});
test('managed record validation binds URI to all identity fields', () => {
  const input = { uri: 'at://did:plc:owner/social.skylog.game.log/key', repoDid: 'did:plc:owner', createdByDid: 'did:plc:owner', collection: 'social.skylog.game.log', rkey: 'key', subjectType: 'game_log' };
  assert.equal(parseManagedRecordPayload(input).uri, input.uri);
  assert.throws(() => parseManagedRecordPayload({ ...input, uri: 'at://did:plc:victim/social.skylog.game.log/key' }));
});
test('image URL policy rejects credentials, ports and deceptive hosts', () => {
  for (const url of ['https://images.igdb.com:444/image.jpg', 'https://user:pass@images.igdb.com/image.jpg', 'https://images.igdb.com.evil.test/image.jpg', 'javascript:alert(1)']) assert.equal(getIgdbImageUrl(url), undefined);
  assert.equal(sanitizeWebUrl('javascript:alert(1)'), undefined);
  assert.ok(getIgdbImageUrl('https://images.igdb.com/igdb/image/upload/t_thumb/foo.jpg', 'cover_big')?.includes('/t_cover_big/'));
});
