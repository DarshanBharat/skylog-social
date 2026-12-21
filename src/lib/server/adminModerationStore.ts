import { getServerPersistence } from '$lib/server/persistence';
import type { HiddenSubjectRecord } from '$lib/server/persistence/models';

export type { HiddenSubjectRecord } from '$lib/server/persistence/models';

export async function listHiddenSubjects() {
  return getServerPersistence().adminModeration.listHiddenSubjects();
}

export async function hideSubject(input: Omit<HiddenSubjectRecord, 'id' | 'hiddenAt'>) {
  return getServerPersistence().adminModeration.hideSubject(input);
}
