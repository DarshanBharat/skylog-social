import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decrypt } from '../../src/lib/server/crypto';
import { readSessionProfile, setEncryptedSessionCookie, clearSessionCookie } from '../../src/lib/server/sessionCookieService';

const profile = { did: 'did:plc:abcdefghijklmnopqrstuvwx', handle: 'sample.bsky.social', authenticated: true };
function issue(url: string) {
  let issued: { name: string; value: string; options: any } | undefined;
  setEncryptedSessionCookie({ set: (name, value, options) => { issued = { name, value, options }; } }, url, {
    profile: { ...profile, accessJwt: 'secret-access-token' }, refresh_token: 'secret-refresh-token'
  });
  return issued!;
}

test('HTTPS server session is HttpOnly, Secure, SameSite=Lax and has no OAuth credentials', () => {
  const cookie = issue('https://skylog.social/login');
  assert.equal(cookie.name, 'skylog_session');
  assert.equal(cookie.options.httpOnly, true);
  assert.equal(cookie.options.secure, true);
  assert.equal(cookie.options.sameSite, 'lax');
  assert.equal(cookie.options.path, '/');
  const payload = decrypt(cookie.value);
  assert.equal(payload.includes('secret-access-token'), false);
  assert.equal(payload.includes('secret-refresh-token'), false);
  assert.equal(readSessionProfile(JSON.parse(payload))?.did, profile.did);
});

test('reissuing a login rotates the encrypted cookie and tampering is rejected', () => {
  const first = issue('https://skylog.social/login');
  const second = issue('https://skylog.social/login');
  assert.notEqual(first.value, second.value);
  const segments = first.value.split(':');
  segments[2] = (segments[2][0] === '0' ? '1' : '0') + segments[2].slice(1);
  assert.throws(() => decrypt(segments.join(':')));
});

test('expired, non-finite and unauthenticated cookie profiles are rejected', () => {
  for (const expiresAt of [Date.now() - 1, 0, NaN, Infinity]) assert.equal(readSessionProfile({ expiresAt, profile }), null);
  assert.equal(readSessionProfile({ expiresAt: Date.now() + 10000, profile: { ...profile, authenticated: false } }), null);
});

test('only loopback HTTP development omits Secure and logout deletes the same cookie path', () => {
  for (const host of ['localhost', '127.0.0.1', '[::1]']) assert.equal(issue(`http://${host}:5173/login`).options.secure, false);
  assert.equal(issue('http://skylog.social/login').options.secure, true);
  let deleted: unknown;
  clearSessionCookie({ delete: (name, options) => { deleted = [name, options]; } });
  assert.deepEqual(deleted, ['skylog_session', { path: '/' }]);
});
