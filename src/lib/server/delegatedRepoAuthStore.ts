import { getServerPersistence } from '$lib/server/persistence';
import type { DelegatedRepoAuthRecord } from '$lib/server/persistence/models';

export type { DelegatedRepoAuthRecord } from '$lib/server/persistence/models';

export async function upsertDelegatedRepoAuth(record: Omit<DelegatedRepoAuthRecord, 'updatedAt'>) {
  return getServerPersistence().delegatedRepoAuth.upsert(record);
}

export async function getDelegatedRepoAuth(did: string) {
  return getServerPersistence().delegatedRepoAuth.getByDid(did);
}

export async function deleteDelegatedRepoAuth(did: string) {
  return getServerPersistence().delegatedRepoAuth.deleteByDid(did);
}

export async function revokeDelegatedRepoAuth(did: string, reason?: string) {
  return getServerPersistence().delegatedRepoAuth.revoke(did, reason);
}

export async function noteDelegatedRepoAuthValidation(
  did: string,
  input: { ok: boolean; error?: string; deleteAttempt?: boolean }
) {
  return getServerPersistence().delegatedRepoAuth.noteValidation(did, input);
}

export async function listDelegatedRepoAuthRecords() {
  return getServerPersistence().delegatedRepoAuth.list();
}
