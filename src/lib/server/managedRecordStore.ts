import { getServerPersistence } from '$lib/server/persistence';
import type { ManagedRecord, ManagedRecordModerationUpdate } from '$lib/server/persistence/models';

export type { ManagedRecord } from '$lib/server/persistence/models';

export async function upsertManagedRecord(record: ManagedRecord) {
  return getServerPersistence().managedRecords.upsert(record);
}

export async function getManagedRecordByUri(uri: string) {
  return getServerPersistence().managedRecords.getByUri(uri);
}

export async function listManagedRecords(limit = 100) {
  return getServerPersistence().managedRecords.list(limit);
}

export async function markManagedRecordModerationState(
  uri: string,
  input: ManagedRecordModerationUpdate
) {
  return getServerPersistence().managedRecords.markModerationState(uri, input);
}
