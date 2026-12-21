export function assertSkylogOAuthMetadata(
  metadata: { client_id: string; redirect_uris: readonly string[] },
  expectedClientId: string
) {
  const clientId = new URL(expectedClientId);
  const expectedRedirect = clientId.protocol === 'http:'
    ? clientId.searchParams.get('redirect_uri')
    : new URL('/login', clientId.origin).href;
  if (metadata.client_id !== expectedClientId || !expectedRedirect ||
      metadata.redirect_uris.length !== 1 || metadata.redirect_uris[0] !== expectedRedirect) {
    throw new Error('OAuth client metadata does not match this Skylog instance');
  }
}
