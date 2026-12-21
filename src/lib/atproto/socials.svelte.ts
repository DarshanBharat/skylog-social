import { auth } from './auth.svelte';
import { SKYLOG_COLLECTIONS, SKYLOG_RECORD_KEYS } from './collections';

export interface SocialsRecord {
  discord?: string;
  psn?: string;
  xbox?: string;
  steam?: string;
  nintendo?: string;
  epic?: string;
  riot?: string;
  battleNet?: string;
}

function mapSocialsValue(value: Record<string, any> | undefined): SocialsRecord {
  return {
    discord: value?.discord || '',
    psn: value?.psn || '',
    xbox: value?.xbox || '',
    steam: value?.steam || '',
    nintendo: value?.nintendo || '',
    epic: value?.epic || '',
    riot: value?.riot || '',
    battleNet: value?.battleNet || ''
  };
}

export async function getSocials(repo: string): Promise<SocialsRecord> {
  try {
    const exactRes = await fetch(
      `/api/bsky/record?repo=${encodeURIComponent(repo)}&collection=${encodeURIComponent(SKYLOG_COLLECTIONS.profileSocials)}&rkey=${encodeURIComponent(SKYLOG_RECORD_KEYS.self)}`
    );

    if (exactRes.ok) {
      const exactData = await exactRes.json();
      return mapSocialsValue(exactData.value || {});
    }

    const res = await fetch(
      `/api/bsky/records?repo=${encodeURIComponent(repo)}&collection=${encodeURIComponent(SKYLOG_COLLECTIONS.profileSocials)}&limit=10`
    );

    if (!res.ok) {
      return {};
    }

    const data = await res.json();
    const records = Array.isArray(data.records) ? data.records : [];
    const selfRecord =
      records.find((record: any) => String(record?.uri || '').endsWith(`/${SKYLOG_RECORD_KEYS.self}`)) ??
      records[0];

    if (!selfRecord) {
      return {};
    }

    return mapSocialsValue(selfRecord.value || {});
  } catch (err) {
    console.error('Failed to get socials:', err);
    return {};
  }
}

export async function saveSocials(repo: string, socials: SocialsRecord) {
  const canWrite = await auth.ensureWritableSession();
  if (!auth.user?.authenticated || !canWrite) {
    throw new Error('Sign in with Bluesky again to save social accounts.');
  }

  const createdAt = new Date().toISOString();
  await auth.agent.api.com.atproto.repo.putRecord({
    repo,
    collection: SKYLOG_COLLECTIONS.profileSocials,
    rkey: SKYLOG_RECORD_KEYS.self,
    record: {
      $type: SKYLOG_COLLECTIONS.profileSocials,
      discord: (socials.discord || '').trim(),
      psn: (socials.psn || '').trim(),
      xbox: (socials.xbox || '').trim(),
      steam: (socials.steam || '').trim(),
      nintendo: (socials.nintendo || '').trim(),
      epic: (socials.epic || '').trim(),
      riot: (socials.riot || '').trim(),
      battleNet: (socials.battleNet || '').trim(),
      createdAt,
      updatedAt: createdAt
    }
  });
}
