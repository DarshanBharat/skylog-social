import { dev } from '$app/environment';
import type { ServerPersistence } from './contracts';
import { createFilePersistence } from './fileState';
import { isPostgresConfigured } from './postgres';
import { createPostgresPersistence } from './postgresState';

let persistence: ServerPersistence | null = null;

export function getServerPersistence() {
  if (!persistence) {
    if (isPostgresConfigured()) {
      persistence = createPostgresPersistence();
    } else if (dev) {
      persistence = createFilePersistence();
    } else {
      throw new Error('DATABASE_URL is required in production');
    }
  }

  return persistence;
}
