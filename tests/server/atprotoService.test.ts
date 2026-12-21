import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Secp256k1Keypair } from '@atproto/crypto';
import { createAuthVerifier } from '../../src/lib/server/authTokens';
import { didDocumentUrl, isPublicAddress } from '../../src/lib/server/publicJson';
import { SKYLOG_SERVICE_AUTH_METHOD } from '../../src/lib/atproto/serviceAuth';

const did = 'did:plc:abcdefghijklmnopqrstuvwx';
const audience = 'did:web:skylog.social';
const key = await Secp256k1Keypair.create();
const now = Math.floor(Date.now() / 1000);
const doc = { id: did, verificationMethod: [{ id: `${did}#atproto`, controller: did, publicKeyMultibase: key.did().slice(8) }] };
async function token(overrides = {}, signingKey = key) {
  const head = Buffer.from(JSON.stringify({ alg: 'ES256K', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify({ iss: did, aud: audience, iat: now, exp: now + 60, ...overrides })).toString('base64url');
  const data = `${head}.${body}`;
  return `${data}.${Buffer.from(await signingKey.sign(new TextEncoder().encode(data))).toString('base64url')}`;
}
test('valid DID-signed service token authenticates', async () => {
  const verify = createAuthVerifier(async url => { assert.equal(url.href, `https://plc.directory/${did}`); return doc; });
  assert.equal((await verify(`Bearer ${await token()}`, { serviceAudiences: [audience] })).did, did);
});
test('failed signature never authenticates, including development', async () => {
  const other = await Secp256k1Keypair.create();
  assert.equal((await createAuthVerifier(async () => doc)(`Bearer ${await token({}, other)}`, { serviceAudiences: [audience] })).did, null);
});

test('OAuth service authentication accepts the Skylog method and rejects unrelated methods', async () => {
  const verify = createAuthVerifier(async () => doc);
  assert.equal((await verify(`Bearer ${await token({ lxm: SKYLOG_SERVICE_AUTH_METHOD })}`, { serviceAudiences: [audience] })).did, did);
  assert.equal((await verify(`Bearer ${await token({ lxm: 'com.atproto.repo.deleteRecord' })}`, { serviceAudiences: [audience] })).did, null);
});
test('untrusted OAuth issuer cannot authenticate an arbitrary DID or trigger a fetch', async () => {
  const verify = createAuthVerifier(async () => { throw new Error('Should not fetch'); });
  for (const iss of ['https://attacker.invalid', 'https://127.0.0.1']) {
    assert.equal((await verify(`Bearer ${await token({ iss, sub: did })}`)).did, null);
  }
});
test('audience restrictions remain enforced after caching a token', async () => {
  const verify = createAuthVerifier(async () => doc);
  const auth = `Bearer ${await token()}`;
  assert.equal((await verify(auth, { serviceAudiences: [audience] })).did, did);
  assert.equal((await verify(auth, { serviceAudiences: ['did:web:other.social'] })).did, null);
  assert.equal((await verify(auth)).did, null);
});
test('missing expiry, expired tokens, future issuance and excessive lifetimes are rejected', async () => {
  const verify = createAuthVerifier(async () => doc);
  for (const claim of [{ exp: undefined }, { exp: now - 1 }, { iat: now + 100 }, { exp: now + 86400 }]) {
    assert.equal((await verify(`Bearer ${await token(claim)}`, { serviceAudiences: [audience] })).did, null);
  }
});
test('DID document and verification key must belong to the issuer', async () => {
  const auth = `Bearer ${await token()}`;
  for (const invalid of [{ ...doc, id: 'did:web:attacker.invalid' }, { ...doc, verificationMethod: [{ ...doc.verificationMethod[0], controller: 'did:web:attacker.invalid' }] }]) {
    assert.equal((await createAuthVerifier(async () => invalid)(auth, { serviceAudiences: [audience] })).did, null);
  }
});
test('legacy session verification uses only the fixed PDS and checks subject', async () => {
  const verify = createAuthVerifier(async (url, headers) => {
    assert.equal(url.origin, 'https://bsky.social');
    assert.ok(headers?.Authorization);
    return { did };
  });
  assert.equal((await verify(`Bearer ${await token({ iss: 'did:web:bsky.social', sub: did })}`)).did, did);
  assert.equal((await verify(`Bearer ${await token({ iss: 'did:web:bsky.social', sub: 'did:web:wrong.invalid' })}`)).did, null);
  assert.equal((await verify('Bearer opaque-access-token')).did, did);
});
test('identity URLs reject URI injection and IP policy blocks private/reserved destinations', () => {
  for (const value of ['did:web:host.invalid/path', 'did:web:host.invalid:443', 'did:web:host.invalid@localhost', 'did:plc:../../admin']) {
    assert.throws(() => didDocumentUrl(value));
  }
  for (const ip of ['127.0.0.1', '10.0.0.1', '169.254.169.254', '172.16.0.1', '192.168.1.1', '100.64.0.1', '::1', '::ffff:127.0.0.1', 'fe80::1', 'fc00::1', '2001:db8::1']) {
    assert.equal(isPublicAddress(ip), false, ip);
  }
  assert.equal(isPublicAddress('8.8.8.8'), true);
  assert.equal(isPublicAddress('2606:4700:4700::1111'), true);
});
