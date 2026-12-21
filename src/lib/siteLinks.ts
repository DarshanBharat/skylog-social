import { env } from '$env/dynamic/public';

const SKYLOG_ORIGIN = 'https://skylog.social';

function trimTrailingSlash(value: string) {
  return value.replace(/\/+$/, '');
}

function isLocalOrigin(origin: string) {
  try {
    const { hostname } = new URL(origin);
    return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1' || hostname === '[::1]';
  } catch {
    return false;
  }
}

export function getCanonicalSiteOrigin(currentOrigin = '') {
  const configuredOrigin = trimTrailingSlash(String(env.PUBLIC_SITE_ORIGIN || '').trim());
  if (configuredOrigin) return configuredOrigin;

  return SKYLOG_ORIGIN;
}

export function getReviewEntryHref(handle: string, recordUri: string) {
  return `/profile/${encodeURIComponent(handle)}/entry/${encodeURIComponent(recordUri)}`;
}

export function getReviewEntryUrl(input: { handle: string; recordUri: string; currentOrigin?: string }) {
  return `${getCanonicalSiteOrigin(input.currentOrigin)}${getReviewEntryHref(input.handle, input.recordUri)}`;
}
