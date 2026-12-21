import { auth } from './auth.svelte';
import { SKYLOG_COLLECTIONS } from './collections';

export type LogStatus = 'playing' | 'completed' | 'dropped' | 'backlog' | 'wishlist';

export interface UserLogSummary {
  statuses: LogStatus[];
  latestCreatedAt: string;
  platforms: string[];
}

class UserLogsStore {
  #index = $state<Record<string, UserLogSummary>>({});
  #isLoading = $state(false);
  #loadedForDid = $state<string | null>(null);

  get index() {
    return this.#index;
  }

  get isLoading() {
    return this.#isLoading;
  }

  async ensureLoaded(force = false) {
    await auth.restorePromise;

    const did = auth.user?.did;
    if (!auth.user?.authenticated || !did || !auth.hasAuthenticatedSession) {
      this.#index = {};
      this.#loadedForDid = null;
      return;
    }

    if (!force && this.#loadedForDid === did && Object.keys(this.#index).length > 0) {
      return;
    }

    this.#isLoading = true;
    try {
      const res = await auth.agent.api.com.atproto.repo.listRecords({
        repo: did,
        collection: SKYLOG_COLLECTIONS.gameLog,
        limit: 100
      });
      const records = Array.isArray(res.data.records) ? res.data.records : [];
      const nextIndex: Record<string, UserLogSummary> = {};

      for (const record of records) {
        const value = record?.value ?? {};
        let gameId = String(value.gameId ?? '').trim();
        if (!gameId) continue;
        if (!gameId.startsWith('igdb-') && !gameId.startsWith('rawg-')) {
          gameId = `igdb-${gameId}`;
        }

        const rawStatus = String(value.status ?? 'completed').toLowerCase();
        const status: LogStatus = rawStatus === 'wishlist' ? 'wishlist' : rawStatus === 'playing' || rawStatus === 'dropped' || rawStatus === 'backlog' ? rawStatus : 'completed';
        const createdAt = typeof value.createdAt === 'string' ? value.createdAt : new Date().toISOString();
        const platform = typeof value.platform === 'string' ? value.platform.trim() : '';

        if (!nextIndex[gameId]) {
          nextIndex[gameId] = {
            statuses: [],
            latestCreatedAt: createdAt,
            platforms: []
          };
        }

        const entry = nextIndex[gameId];
        if (!entry.statuses.includes(status)) entry.statuses.push(status);
        if (createdAt > entry.latestCreatedAt) entry.latestCreatedAt = createdAt;
        if (platform && !entry.platforms.includes(platform)) entry.platforms.push(platform);
      }

      this.#index = nextIndex;
      this.#loadedForDid = did;
    } catch (err) {
      console.error('Failed to load user log index:', err);
      this.#index = {};
      this.#loadedForDid = did;
    } finally {
      this.#isLoading = false;
    }
  }

  invalidate() {
    this.#loadedForDid = null;
  }
}

export const userLogs = new UserLogsStore();
