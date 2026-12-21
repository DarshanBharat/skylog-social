export function hasOAuthCallback(search: string, hash = '') {
  return [search, hash].some((part) => {
    const params = new URLSearchParams(part.replace(/^[?#]/, ''));
    return params.has('state') && (params.has('code') || params.has('error'));
  });
}

export function signInErrorMessage(error: unknown, handle: string) {
  const message = error instanceof Error ? error.message : '';
  if (/does not resolve|unable to resolve handle|invalid handle/i.test(message)) {
    return `Bluesky could not find “${handle}”. Check the handle in your Bluesky profile and try again.`;
  }
  // OAuth errors can include authorization codes, state, provider URLs or token data.
  return 'Could not connect to Bluesky. Please try again.';
}
