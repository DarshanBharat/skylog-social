import { error, type RequestEvent } from '@sveltejs/kit';
import { dev } from '$app/environment';
import { env } from '$env/dynamic/private';
import { PRIMARY_ADMIN_HANDLE, isPrimaryAdminHandle } from '$lib/admin';

function configuredAdminDids() {
  return (env.PRIMARY_ADMIN_DIDS || env.PRIMARY_ADMIN_DID || '')
    .split(',')
    .map((did) => did.trim())
    .filter(Boolean);
}

function isConfiguredAdminDid(did: string | null | undefined) {
  if (!did) return false;
  return configuredAdminDids().includes(did.trim());
}

export function requirePrimaryAdminAccess(event: RequestEvent) {
  const user = event.locals.user || null;
  if (!user || user.authenticated !== true) {
    throw error(401, 'Authentication required');
  }

  const adminDids = configuredAdminDids();
  if (adminDids.length > 0) {
    if (!isConfiguredAdminDid(user.did)) {
      throw error(403, 'Admin access is restricted');
    }

    return {
      handle: user.handle || null,
      did: user.did || null
    };
  }

  if (!dev) {
    throw error(403, 'Admin access is restricted');
  }

  const handle = user.handle || null;
  if (!isPrimaryAdminHandle(handle)) {
    throw error(403, 'Admin access is restricted');
  }

  return {
    handle,
    did: user.did || null
  };
}

export function isPrimaryAdminUser(user: App.Locals['user']) {
  if (!user || user.authenticated !== true) return false;

  const adminDids = configuredAdminDids();
  if (adminDids.length > 0) {
    return isConfiguredAdminDid(user.did);
  }

  return dev && Boolean(PRIMARY_ADMIN_HANDLE) && isPrimaryAdminHandle(user.handle);
}
