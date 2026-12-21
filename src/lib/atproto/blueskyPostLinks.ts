export function parseAtUri(uri: string) {
  if (!uri.startsWith('at://')) return null;
  const [repo, collection, rkey] = uri.replace('at://', '').split('/');
  if (!repo || !collection || !rkey) return null;
  return { repo, collection, rkey };
}

export function blueskyPostUrlFromAtUri(uri: string, fallbackHandle?: string) {
  const parsed = parseAtUri(uri);
  if (!parsed || parsed.collection !== 'app.bsky.feed.post') return undefined;
  const actor = fallbackHandle || parsed.repo;
  return `https://bsky.app/profile/${actor}/post/${parsed.rkey}`;
}

export async function resolveLiveBlueskyPostUrls(
  uris: Array<string | undefined>,
  fallbackHandle: string,
  fetcher: typeof fetch = fetch
) {
  const uniqueUris = Array.from(
    new Set(
      uris.filter((uri): uri is string => {
        const parsed = typeof uri === 'string' ? parseAtUri(uri) : null;
        return parsed?.collection === 'app.bsky.feed.post';
      })
    )
  );

  const urls = new Map<string, string>();
  for (let i = 0; i < uniqueUris.length; i += 25) {
    const params = new URLSearchParams();
    for (const uri of uniqueUris.slice(i, i + 25)) {
      params.append('uris', uri);
    }

    try {
      const response = await fetcher(`https://public.api.bsky.app/xrpc/app.bsky.feed.getPosts?${params}`, {
        headers: { Accept: 'application/json' }
      });
      if (!response.ok) continue;

      const data = await response.json().catch(() => null);
      const posts = Array.isArray(data?.posts) ? data.posts : [];
      for (const post of posts) {
        if (typeof post?.uri !== 'string') continue;
        urls.set(
          post.uri,
          `https://bsky.app/profile/${post.author?.handle || fallbackHandle}/post/${post.uri.split('/').pop()}`
        );
      }
    } catch {
      // A stale Bluesky share must never hide or break the Skylog record.
    }
  }

  return urls;
}

export async function resolveSkylogRecordPostUrl(
  value: { blueskyPostUri?: unknown },
  handle: string,
  fetcher: typeof fetch = fetch
) {
  const uri = typeof value.blueskyPostUri === 'string' ? value.blueskyPostUri : undefined;
  if (!uri) return undefined;
  const urls = await resolveLiveBlueskyPostUrls([uri], handle, fetcher);
  return urls.get(uri);
}
