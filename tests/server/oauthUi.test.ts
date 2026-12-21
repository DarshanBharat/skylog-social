import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hasOAuthCallback, signInErrorMessage } from '../../src/lib/oauthUi';

test('OAuth callback UI recognizes query and fragment responses, including denial', () => {
  assert.equal(hasOAuthCallback('?state=opaque&code=opaque'), true);
  assert.equal(hasOAuthCallback('', '#state=opaque&code=opaque&iss=https%3A%2F%2Fbsky.social'), true);
  assert.equal(hasOAuthCallback('', '#state=opaque&error=access_denied'), true);
  for (const value of ['', '?next=/games/hades?log=1', '?code=opaque', '?state=opaque']) {
    assert.equal(hasOAuthCallback(value), false);
  }
});

test('provider errors cannot expose token or callback contents to the user', () => {
  const secret = 'do-not-display-this-token';
  for (const error of [new Error(`access_token=${secret}&state=${secret}`), { access_token: secret }, new Error(`invalid handle: ${secret}`)]) {
    assert.equal(signInErrorMessage(error, 'sample.bsky.social').includes(secret), false);
  }
  assert.match(signInErrorMessage(new Error('Unable to resolve handle'), 'sample.bsky.social'), /sample\.bsky\.social/);
});
