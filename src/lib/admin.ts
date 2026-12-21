import { env } from '$env/dynamic/public';

export const PRIMARY_ADMIN_HANDLE = env.PUBLIC_PRIMARY_ADMIN_HANDLE || '';

export function normalizeHandle(handle: string | null | undefined) {
  return (handle || '').replace(/^@/, '').trim().toLowerCase();
}

export function isPrimaryAdminHandle(handle: string | null | undefined) {
  if (!PRIMARY_ADMIN_HANDLE) return false;
  return normalizeHandle(handle) === normalizeHandle(PRIMARY_ADMIN_HANDLE);
}
