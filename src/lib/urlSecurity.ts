export type UrlPolicy = {
  protocols?: string[];
  hosts?: string[];
  hostSuffixes?: string[];
};

const DEFAULT_WEB_PROTOCOLS = ['https:', 'http:'];

export function parseSafeUrl(value: unknown, policy: UrlPolicy = {}) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }

  const protocols = policy.protocols ?? DEFAULT_WEB_PROTOCOLS;
  if (!protocols.includes(url.protocol)) return null;
  if (url.username || url.password) return null;

  const hostname = url.hostname.toLowerCase();
  if (policy.hosts?.length && !policy.hosts.map((host) => host.toLowerCase()).includes(hostname)) {
    return null;
  }

  if (
    policy.hostSuffixes?.length &&
    !policy.hostSuffixes.some((suffix) => {
      const normalized = suffix.toLowerCase();
      return hostname === normalized || hostname.endsWith(`.${normalized}`);
    })
  ) {
    return null;
  }

  return url;
}

export function sanitizeWebUrl(value: unknown, policy: UrlPolicy = {}) {
  return parseSafeUrl(value, policy)?.toString();
}

export function getIgdbImageUrl(value: unknown, size?: string) {
  const url = parseSafeUrl(value, {
    protocols: ['https:'],
    hosts: ['images.igdb.com']
  });
  if (!url) return undefined;
  if (url.port) return undefined;

  if (size) {
    url.pathname = url.pathname.replace(/\/t_[^/]+\//, `/t_${size}/`);
  }

  if (size?.includes('logo') || url.pathname.includes('/t_logo_')) {
    url.pathname = url.pathname.replace(/\.jpg$/i, '.png');
  }

  return url.toString();
}

export function getProxiedIgdbImageUrl(value: unknown, size = 'cover_big') {
  const imageUrl = getIgdbImageUrl(value, size);
  return imageUrl ? `/api/proxy/image?url=${encodeURIComponent(imageUrl)}` : '';
}
