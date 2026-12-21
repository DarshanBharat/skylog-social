import { drizzle } from 'drizzle-orm/node-postgres';
import { getPostgresPool } from './postgres';
import * as schema from './schema';

let dbInstance: ReturnType<typeof drizzle<typeof schema>> | null = null;

export function getDb() {
  if (!dbInstance) {
    const pool = getPostgresPool();
    dbInstance = drizzle(pool, { schema });
  }
  return dbInstance;
}
