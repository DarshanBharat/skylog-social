import { isPrimaryAdminHandle } from '$lib/admin';
import { auth } from '$lib/atproto/auth.svelte';

export type HiddenSubjectMap = {
  byId: Set<string>;
};

export function createEmptyHiddenSubjectMap(): HiddenSubjectMap {
  return {
    byId: new Set<string>()
  };
}

export async function loadHiddenSubjectMap() {
  if (!isPrimaryAdminHandle(auth.user?.handle)) {
    return createEmptyHiddenSubjectMap();
  }

  try {
    await auth.restorePromise;
    if (!(await auth.ensureServerSession())) {
      return createEmptyHiddenSubjectMap();
    }

    const res = await fetch('/api/admin/moderation');
    if (!res.ok) return createEmptyHiddenSubjectMap();
    const data = await res.json();
    const hiddenSubjects = Array.isArray(data.hiddenSubjects) ? data.hiddenSubjects : [];
    return {
      byId: new Set<string>(hiddenSubjects.map((subject: { subjectId?: string }) => String(subject.subjectId || '')))
    };
  } catch {
    return createEmptyHiddenSubjectMap();
  }
}
