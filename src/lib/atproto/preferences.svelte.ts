import { auth } from './auth.svelte';
import { SKYLOG_COLLECTIONS, SKYLOG_RECORD_KEYS } from './collections';

export interface PreferencesRecord {
  defaultLogVisibility?: 'public' | 'private' | 'followers';
  crosspostByDefault?: boolean;
  showSpoilerWarnings?: boolean;
  allowFriendActivity?: boolean;
  favoritePlatforms?: string[];
}

export async function getPreferences(repo: string): Promise<PreferencesRecord> {
  try {
    const res = await fetch(
      `/api/bsky/records?repo=${encodeURIComponent(repo)}&collection=${encodeURIComponent(SKYLOG_COLLECTIONS.profilePreferences)}&limit=1`
    );
    if (!res.ok) return {};
    const data = await res.json();
    const record = Array.isArray(data.records) ? data.records[0] : null;
    const val = record?.value || {};
    return {
      defaultLogVisibility: val.defaultLogVisibility,
      crosspostByDefault: val.crosspostByDefault,
      showSpoilerWarnings: val.showSpoilerWarnings,
      allowFriendActivity: val.allowFriendActivity,
      favoritePlatforms: Array.isArray(val.favoritePlatforms) ? val.favoritePlatforms : []
    };
  } catch {
    return {};
  }
}

export async function savePreferences(repo: string, prefs: PreferencesRecord) {
  if (!auth.user?.authenticated) throw new Error('Authentication required');

  await auth.agent.api.com.atproto.repo.putRecord({
    repo,
    collection: SKYLOG_COLLECTIONS.profilePreferences,
    rkey: SKYLOG_RECORD_KEYS.self,
    record: {
      $type: SKYLOG_COLLECTIONS.profilePreferences,
      ...prefs,
      updatedAt: new Date().toISOString()
    }
  });
}
