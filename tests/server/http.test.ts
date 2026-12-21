import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HttpError, readJsonBody, readLimitedArrayBuffer, toErrorResponse } from '../../src/lib/server/http';
import { error } from '@sveltejs/kit';

test('invalid JSON and advertised oversized bodies are rejected', async () => {
  await assert.rejects(readJsonBody(new Request('https://app.test', { method: 'POST', body: '{' })), { status: 400 });
  await assert.rejects(readJsonBody(new Request('https://app.test', { method: 'POST', body: '{}', headers: { 'content-length': '100' } }), 10), { status: 413 });
});
test('chunked bodies are bounded and the stream is cancelled on overflow', async () => {
  let cancelled = false;
  const stream = new ReadableStream({ pull(c) { c.enqueue(new Uint8Array(10)); }, cancel() { cancelled = true; } });
  const request = new Request('https://app.test', { method: 'POST', body: stream, duplex: 'half' } as RequestInit);
  await assert.rejects(readLimitedArrayBuffer(request, 15), { status: 413 });
  assert.equal(cancelled, true);
});
test('typed HTTP errors preserve their status', () => {
  assert.equal(toErrorResponse(new HttpError(413, 'Too large')).status, 413);
  try { error(403, 'Forbidden'); }
  catch (err) { assert.equal(toErrorResponse(err).status, 403); }
});
