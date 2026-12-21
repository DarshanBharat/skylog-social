import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createManagedRecordService } from '../../src/lib/server/atprotoService';
import { verifyManagedRecordOnPds } from '../../src/lib/server/managedRecordVerification';
import { parseManagedRecordPayload } from '../../src/lib/server/validation';

const alice = 'did:plc:abcdefghijklmnopqrstuvwx';
const bob = 'did:plc:zyxwvutsrqponmlkjihgfedc';
const collection = 'social.skylog.game.log';
function input(did = alice) {
  return parseManagedRecordPayload({ uri: `at://${did}/${collection}/sample`, repoDid: did, createdByDid: did, collection, rkey: 'sample', subjectType: 'game_log', cid: 'current-cid', recordValue: { $type: collection, review: 'untrusted client text' } });
}
function harness(authenticatedDid: string | null = alice) {
  const records = new Map();
  let verifications = 0, deletes = 0;
  const service = createManagedRecordService({
    resolveAuth: async () => ({ did: authenticatedDid }), resolveDid: async () => authenticatedDid,
    getRecord: async uri => records.get(uri) ?? null,
    verifyRecord: async () => { verifications++; return { cid: 'current-cid', recordValue: { $type: collection, review: 'verified PDS text' } }; },
    saveRecord: async record => { records.set(record.uri, record); return record; },
    markDeleted: async () => { deletes++; return null; }, deleteAppView: async () => {}
  });
  return { service, records, counts: () => ({ verifications, deletes }) };
}

test('user A cannot register or delete user B records; rejected requests never reach persistence', async () => {
  const h = harness();
  await assert.rejects(h.service.registerManagedAtprotoRecord(input(bob), 'Bearer sample'), { status: 403 });
  await assert.rejects(h.service.deleteManagedAtprotoRecord(input(bob).uri, 'Bearer sample'), { status: 403 });
  assert.equal(h.records.size, 0);
  assert.deepEqual(h.counts(), { verifications: 0, deletes: 0 });
});

test('revoked/missing credentials reject registration and deletion', async () => {
  const h = harness(null);
  await assert.rejects(h.service.registerManagedAtprotoRecord(input(), null), { status: 401 });
  await assert.rejects(h.service.deleteManagedAtprotoRecord(input().uri, null), { status: 401 });
  assert.deepEqual(h.counts(), { verifications: 0, deletes: 0 });
});

test('owner registrations use verified PDS text; duplicate and concurrent identical requests address one record', async () => {
  const h = harness();
  await Promise.all(Array.from({ length: 3 }, () => h.service.registerManagedAtprotoRecord(input(), 'Bearer sample')));
  assert.equal(h.records.size, 1);
  assert.equal(h.records.get(input().uri).recordValue.review, 'verified PDS text');
  await h.service.deleteManagedAtprotoRecord(input().uri, 'Bearer sample');
  assert.equal(h.counts().deletes, 1);
});

function doc(endpoint = 'https://pds.example') {
  return { id: alice, service: [{ id: `${alice}#atproto_pds`, type: 'AtprotoPersonalDataServer', serviceEndpoint: endpoint }] };
}
function remote(overrides = {}) {
  return { uri: input().uri, cid: 'current-cid', value: { $type: collection, review: 'verified' }, ...overrides };
}

test('record verification resolves the current PDS by DID, independent of handle changes and custom domains', async () => {
  for (const endpoint of ['https://pds.example', 'https://migrated-pds.example']) {
    const calls: URL[] = [];
    const result = await verifyManagedRecordOnPds({ ...input(), createdByHandle: 'new.custom.example' }, async url => {
      calls.push(url);
      if (calls.length === 1) return doc(endpoint);
      assert.equal(url.origin, endpoint);
      assert.equal(url.searchParams.get('repo'), alice);
      return remote();
    });
    assert.equal(result.recordValue.review, 'verified');
    assert.equal(calls[0].href, `https://plc.directory/${alice}`);
  }
});

test('upstream errors and deleted records fail closed; stale CID and wrong owner/type responses are rejected', async () => {
  await assert.rejects(verifyManagedRecordOnPds(input(), async () => { throw Error('404'); }), { status: 502 });
  for (const record of [remote({ uri: input(bob).uri }), remote({ value: {} }), remote({ cid: '' }), remote({ value: [] })]) {
    await assert.rejects(verifyManagedRecordOnPds(input(), async url => url.hostname === 'plc.directory' ? doc() : record), { status: 502 });
  }
  await assert.rejects(verifyManagedRecordOnPds(input(), async url => url.hostname === 'plc.directory' ? doc() : remote({ cid: 'newer-cid' })), { status: 409 });
});

test('DID document must match the owner and PDS endpoints cannot inject credentials or alternate paths', async () => {
  await assert.rejects(verifyManagedRecordOnPds(input(), async () => ({ ...doc(), id: bob })), { status: 502 });
  for (const endpoint of ['http://pds.example', 'https://user:pass@pds.example', 'https://pds.example/path', 'https://pds.example?url=https://evil.example']) {
    await assert.rejects(verifyManagedRecordOnPds(input(), async () => doc(endpoint)), { status: 502 });
  }
});
