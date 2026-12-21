<script lang="ts">
  import { auth } from '$lib/atproto/auth.svelte';
  import RatingStars from '$lib/components/RatingStars.svelte';
  import { isPrimaryAdminHandle } from '$lib/admin';

  interface GameLog {
    id: string;
    user: {
      handle: string;
      avatar?: string;
      displayName: string;
    };
    game: {
      id: string;
      title: string;
      coverUrl: string;
    };
    status: 'playing' | 'completed' | 'dropped' | 'backlog' | 'wishlist';
    rating?: number;
    review?: string;
    spoiler?: boolean;
    hoursPlayed?: number;
    platform?: string;
    recommended?: boolean;
    difficulty?: string;
    replayCount?: number;
    wouldReplay?: boolean;
    mood?: string;
    createdAt: string;
  }

  interface Props {
    friendGameLogs: GameLog[];
    isLoadingFriendLogs: boolean;
    getProxiedUrl: (url: string | undefined | null) => string;
    revealedSpoilers: Set<string>;
    toggleSpoilerReveal: (id: string) => void;
    pendingAdminDeleteUri: string | null;
    adminDeleteVisibleRecord: (uri: string, note?: string) => Promise<void>;
  }

  let {
    friendGameLogs,
    isLoadingFriendLogs,
    getProxiedUrl,
    revealedSpoilers,
    toggleSpoilerReveal,
    pendingAdminDeleteUri,
    adminDeleteVisibleRecord
  }: Props = $props();

  function getRecordUri(value: { uri?: string; id?: string }) {
    const uri = value?.uri || value?.id;
    return typeof uri === 'string' && uri.startsWith('at://') ? uri : null;
  }
</script>

{#if auth.user}
  <div class="space-y-4">
    <h2 class="font-sans font-bold text-[15px] sm:text-[18px] text-white tracking-tight uppercase flex items-center gap-2 border-b border-[#262626] pb-2 leading-tight">
      <span class="material-symbols-outlined text-orange-400 text-[18px] sm:text-[20px]">groups</span>
      Friends Who Logged This
    </h2>

    {#if isLoadingFriendLogs}
      <div class="space-y-3">
        {#each Array(2) as _}
          <div class="bg-[#201f1f] rounded-sm p-3 sm:p-4 border border-[#262626] animate-pulse space-y-3">
            <div class="flex items-center gap-3">
              <div class="w-7 h-7 rounded-full bg-zinc-800"></div>
              <div class="h-3 w-28 bg-zinc-800 rounded-sm"></div>
            </div>
            <div class="h-3 w-20 bg-zinc-800 rounded-sm"></div>
            <div class="h-10 w-full bg-zinc-800 rounded-sm"></div>
          </div>
        {/each}
      </div>
    {:else if friendGameLogs.length > 0}
      <div class="space-y-3">
        {#each friendGameLogs as log (log.id)}
          <div class="bg-[#201f1f] rounded-sm p-3 sm:p-4 border border-[#262626] space-y-3 text-left">
            <div class="flex items-start justify-between gap-3">
              <div class="flex items-center gap-3 min-w-0">
                <div class="w-8 h-8 rounded-full overflow-hidden bg-zinc-800 border border-[#262626] flex-shrink-0">
                  {#if log.user.avatar}
                    <img src={getProxiedUrl(log.user.avatar)} alt="" class="w-full h-full object-cover" />
                  {/if}
                </div>
                <div class="min-w-0">
                  <a href="/profile/{log.user.handle}" class="font-sans text-[12.5px] sm:text-[13px] font-semibold text-white hover:text-[#f38020] transition-colors truncate block">
                    {log.user.displayName}
                  </a>
                  <div class="font-mono text-[8.5px] sm:text-[9px] text-zinc-500 truncate">@{log.user.handle}</div>
                </div>
              </div>
              <span class="shrink-0 font-mono text-[8.5px] sm:text-[9px] uppercase tracking-wider px-1.5 sm:px-2 py-1 rounded-sm border
                {log.status === 'completed' ? 'border-[#f38020] text-[#f38020]' : ''}
                {log.status === 'playing' ? 'border-orange-500/40 text-orange-400' : ''}
                {log.status === 'dropped' ? 'border-rose-500/40 text-rose-400' : ''}
                {log.status === 'backlog' ? 'border-amber-500/40 text-amber-400' : ''}
                {log.status === 'wishlist' ? 'border-fuchsia-500/40 text-fuchsia-300' : ''}">
                {log.status}
              </span>
            </div>

            {#if isPrimaryAdminHandle(auth.user?.handle) && getRecordUri(log)}
              <div class="flex justify-end">
                <button
                  type="button"
                  onclick={() => adminDeleteVisibleRecord(getRecordUri(log)!, 'Deleted inline from game page friend activity')}
                  disabled={pendingAdminDeleteUri === getRecordUri(log)}
                  class="rounded-sm border border-rose-500/25 bg-rose-500/10 px-2.5 py-1 font-mono text-[8.5px] sm:text-[9px] uppercase tracking-[0.16em] text-rose-300 transition-colors hover:border-rose-400/50 hover:text-white disabled:opacity-50 cursor-pointer"
                >
                  {pendingAdminDeleteUri === getRecordUri(log) ? 'Deleting' : 'Admin Delete'}
                </button>
              </div>
            {/if}

            {#if log.rating || log.hoursPlayed || log.platform || log.recommended || log.difficulty || log.replayCount || log.wouldReplay}
              <div class="flex items-center gap-2 flex-wrap pb-1">
                {#if log.rating}
                  <div class="flex items-center text-[#f0e3a6] mr-1 shrink-0">
                    <RatingStars rating={log.rating} size="sm" />
                  </div>
                {/if}
                {#if log.hoursPlayed}
                  <span class="font-sans text-[11px] flex items-center gap-1 shrink-0" style="color: var(--color-text-secondary);"><span class="material-symbols-outlined text-[13px]" style="color: #f59e0b; font-variation-settings: 'wght' 300;">schedule</span> {log.hoursPlayed}h</span>
                {/if}
                {#if log.platform}
                  <span class="font-mono text-[9px] sm:text-[10px] text-zinc-400 border border-[#262626] px-1.5 sm:px-2 py-0.5 rounded-sm shrink-0 truncate max-w-[120px] sm:max-w-none" title={log.platform}>
                    {log.platform}
                  </span>
                {/if}
                {#if log.recommended !== undefined && log.recommended !== null}
                  <span class="font-mono text-[9px] sm:text-[10px] text-zinc-400 border border-[#262626] px-1.5 sm:px-2 py-0.5 rounded-sm flex items-center gap-1 shrink-0">
                    <span class="material-symbols-outlined text-[12px] {log.recommended ? 'text-[#f38020]' : 'text-rose-400'}">
                      {log.recommended ? 'thumb_up' : 'thumb_down'}
                    </span>
                    {log.recommended ? 'Rec' : 'No Rec'}
                  </span>
                {/if}
                {#if log.difficulty}
                  <span class="font-mono text-[9px] sm:text-[10px] text-zinc-400 border border-[#262626] px-1.5 sm:px-2 py-0.5 rounded-sm flex items-center gap-1 shrink-0 max-w-[100px] sm:max-w-none" title={log.difficulty}>
                    <span class="material-symbols-outlined text-[12px] text-amber-400 shrink-0">speed</span>
                    <span class="truncate">{log.difficulty}</span>
                  </span>
                {/if}
                {#if log.replayCount && log.replayCount > 0}
                  <span class="font-mono text-[9px] sm:text-[10px] text-zinc-400 border border-[#262626] px-1.5 sm:px-2 py-0.5 rounded-sm flex items-center gap-1 shrink-0">
                    <span class="material-symbols-outlined text-[12px] text-green-400">replay</span>
                    {log.replayCount}x
                  </span>
                {/if}
                {#if log.wouldReplay !== undefined && log.wouldReplay !== null}
                  <span class="font-mono text-[9px] sm:text-[10px] text-zinc-400 border border-[#262626] px-1.5 sm:px-2 py-0.5 rounded-sm flex items-center gap-1 shrink-0">
                    <span class="material-symbols-outlined text-[12px] text-fuchsia-400">repeat</span>
                    {log.wouldReplay ? 'Replay' : 'No Replay'}
                  </span>
                {/if}
              </div>
            {/if}

            {#if log.review}
              {#if log.spoiler}
                <div class="mt-2">
                  {#if revealedSpoilers.has(log.id)}
                    <p class="font-sans text-[12px] sm:text-[13px] text-[#bfc9c4] leading-relaxed italic">
                      "{log.review}"
                    </p>
                    <button
                      onclick={() => toggleSpoilerReveal(log.id)}
                      class="font-mono text-[9px] uppercase tracking-wider text-amber-500 hover:text-white mt-1 cursor-pointer"
                    >
                      Hide Spoiler
                    </button>
                  {:else}
                    <div class="bg-black/40 border border-[#262626] rounded-sm p-3 flex flex-col items-start gap-2 max-w-xl">
                      <span class="font-mono text-[9px] text-amber-500 uppercase tracking-widest flex items-center gap-1">
                        <span class="material-symbols-outlined text-[13px]">warning</span>
                        Review contains spoilers
                      </span>
                      <button
                        onclick={() => toggleSpoilerReveal(log.id)}
                        class="bg-[#262626] hover:bg-[#323232] text-white px-3 py-1 font-mono text-[10px] uppercase tracking-wider rounded-sm transition-colors cursor-pointer"
                      >
                        Show Review
                      </button>
                    </div>
                  {/if}
                </div>
              {:else}
                <p class="font-sans text-[12px] sm:text-[13px] text-[#bfc9c4] leading-relaxed italic">"{log.review}"</p>
              {/if}
            {/if}

            <div class="font-mono text-[9px] sm:text-[10px] text-zinc-500">
              {new Date(log.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
            </div>
          </div>
        {/each}
      </div>
    {:else}
      <div class="bg-[#201f1f] rounded-sm p-6 sm:p-8 text-center border border-[#262626] text-zinc-500 font-sans text-[12px] sm:text-[13px]">
        No followed players have tracked this game yet.
      </div>
    {/if}
  </div>
{/if}
