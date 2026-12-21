import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { test } from 'node:test';
import { OAuthClient, SessionGetter, OAuthResponseError } from '@atproto/oauth-client';
import { Runtime } from '../../node_modules/@atproto/oauth-client/dist/runtime.js';
import { assertSkylogOAuthMetadata } from '../../src/lib/oauthMetadata';

const did = 'did:plc:abcdefghijklmnopqrstuvwx';
const issuer = 'https://issuer.example';
const redirect = 'https://skylog.example/login';

test('installed SDK generates unpredictable PKCE verifiers with S256 challenges', async () => {
  const runtime = new Runtime({
    getRandomValues: async size => randomBytes(size),
    digest: async bytes => createHash('sha256').update(bytes).digest(),
    createKey: async () => { throw Error('unused'); }
  });
  const first = await runtime.generatePKCE();
  const second = await runtime.generatePKCE();
  assert.equal(first.method, 'S256');
  assert.match(first.verifier, /^[A-Za-z0-9_-]{43}$/);
  assert.notEqual(first.verifier, second.verifier);
  assert.equal(first.challenge, createHash('sha256').update(first.verifier).digest('base64url'));
});

test('Skylog client metadata pins client ID and one exact callback; SDK rejects alternate redirect before discovery', async () => {
  const clientId = 'https://skylog.example/oauth/client-metadata.json';
  assert.doesNotThrow(() => assertSkylogOAuthMetadata({ client_id: clientId, redirect_uris: [redirect] }, clientId));
  for (const metadata of [
    { client_id: 'https://other.example/metadata', redirect_uris: [redirect] },
    { client_id: clientId, redirect_uris: ['https://skylog.example/*'] },
    { client_id: clientId, redirect_uris: [redirect + '/'] },
    { client_id: clientId, redirect_uris: [redirect, 'https://other.example/login'] }
  ]) assert.throws(() => assertSkylogOAuthMetadata(metadata, clientId));
  const context = {
    clientMetadata: { redirect_uris: [redirect] },
    oauthResolver: { resolve: () => { throw Error('discovery must not run'); } }
  };
  await assert.rejects(OAuthClient.prototype.authorize.call(context as any, did, { redirect_uri: 'https://skylog.example/login/extra' }), /Invalid redirect_uri/);
});

function callbackHarness() {
  const states = new Map([['known-state', { iss: issuer, verifier: 'pkce-verifier', dpopKey: {}, authMethod: 'none' }]]);
  const events: string[] = [];
  let exchanges = 0;
  const server = {
    issuer, authMethod: 'none', serverMetadata: { authorization_response_iss_parameter_supported: true },
    clientMetadata: { redirect_uris: [redirect] },
    exchangeCode: async (code: string, verifier: string, uri: string) => {
      exchanges++;
      assert.equal(code, 'one-use-code'); assert.equal(verifier, 'pkce-verifier'); assert.equal(uri, redirect);
      return { sub: did, access_token: 'new-token', refresh_token: 'new-refresh' };
    }
  };
  const context = {
    stateStore: { get: async (key: string) => states.get(key), del: async (key: string) => { states.delete(key); } },
    serverFactory: { fromIssuer: async (value: string) => { assert.equal(value, issuer); return server; } },
    revoke: async (sub: string) => { assert.equal(sub, did); events.push('revoke-old-session'); },
    sessionGetter: { setStored: async () => { events.push('store-new-session'); } },
    createSession: () => ({ did })
  };
  return { callback: (params: URLSearchParams) => OAuthClient.prototype.callback.call(context as any, params), exchanges: () => exchanges, events, states };
}
function response(iss = issuer) {
  return new URLSearchParams({ state: 'known-state', code: 'one-use-code', iss });
}

test('SDK requires stored state and exact issuer; unsuccessful callbacks also consume state', async () => {
  for (const params of [new URLSearchParams({ code: 'one-use-code' }), new URLSearchParams({ state: 'unknown', code: 'one-use-code' }), response('https://attacker.example'), new URLSearchParams({ state: 'known-state', code: 'one-use-code' }), new URLSearchParams({ state: 'known-state', error: 'access_denied' })]) {
    const h = callbackHarness();
    await assert.rejects(h.callback(params));
    assert.equal(h.exchanges(), 0);
    if (params.get('state') === 'known-state') assert.equal(h.states.size, 0);
  }
});

test('SDK consumes callback state once and revokes the previous OAuth session before saving the new one', async () => {
  const h = callbackHarness();
  assert.equal((await h.callback(response())).session.did, did);
  await assert.rejects(h.callback(response()), /Unknown authorization session/);
  assert.equal(h.exchanges(), 1);
  assert.deepEqual(h.events, ['revoke-old-session', 'store-new-session']);
});

function refreshHarness(refresh: (token: any) => Promise<any>) {
  const sessions = new Map<string, any>([[did, { dpopKey: {}, authMethod: 'none', tokenSet: { sub: did, iss: issuer, access_token: 'expired-access', refresh_token: 'single-use-refresh', expires_at: new Date(0).toISOString() } }]]);
  const store = { get: async (key: string) => sessions.get(key), set: async (key: string, value: any) => { sessions.set(key, value); }, del: async (key: string) => { sessions.delete(key); } };
  let previous: Promise<unknown> = Promise.resolve();
  const runtime = {
    hasImplementationLock: true,
    usingLock: <T>(_name: string, fn: () => Promise<T>): Promise<T> => {
      const next = previous.then(fn); previous = next.catch(() => {}); return next;
    }
  };
  const deleted: string[] = [];
  const factory = { fromIssuer: async () => ({ refresh }) };
  const make = () => new SessionGetter(store, factory as any, runtime as any, { onSessionDeleted: sub => { deleted.push(sub); } });
  return { sessions, deleted, first: make(), second: make() };
}

test('two SDK instances sharing a lock and store refresh an expired session only once', async () => {
  let refreshes = 0;
  const h = refreshHarness(async token => {
    refreshes++;
    assert.equal(token.refresh_token, 'single-use-refresh');
    return { ...token, access_token: 'fresh-access', refresh_token: 'rotated-refresh', expires_at: new Date(Date.now() + 3600_000).toISOString() };
  });
  const results = await Promise.all([h.first.getSession(did), h.second.getSession(did)]);
  assert.equal(refreshes, 1);
  assert.ok(results.every(value => value.tokenSet.access_token === 'fresh-access'));
});

test('revoked OAuth refresh removes stored credentials and notifies the application', async () => {
  const h = refreshHarness(async () => { throw new OAuthResponseError(new Response(null, { status: 400 }), { error: 'invalid_grant' }); });
  await assert.rejects(h.first.getSession(did));
  assert.equal(h.sessions.size, 0);
  assert.deepEqual(h.deleted, [did]);
});
