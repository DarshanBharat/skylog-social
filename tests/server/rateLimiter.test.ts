import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rateLimit } from '../../src/lib/server/rateLimiter';
test('rate limits deny overflow and isolate clients and endpoint buckets', () => {
  const key = `test-${Date.now()}`;
  assert.equal(rateLimit('a', key, { max: 1, windowMs: 1000 }).allowed, true);
  assert.equal(rateLimit('a', key, { max: 1, windowMs: 1000 }).allowed, false);
  assert.equal(rateLimit('b', key, { max: 1, windowMs: 1000 }).allowed, true);
  assert.equal(rateLimit('a', `${key}-other`, { max: 1, windowMs: 1000 }).allowed, true);
});
