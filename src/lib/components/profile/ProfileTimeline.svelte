<script lang="ts">
  import FeedItem from '$lib/components/FeedItem.svelte';

  interface Props {
    userLogs: any[];
    isEditableLog: (log: any) => boolean;
    openEditLogByUri: (uri: string) => void;
    removeTimelineEntry: (uri: string) => void;
    removeAdminTimelineEntry: (uri: string) => void;
  }

  let {
    userLogs,
    isEditableLog,
    openEditLogByUri,
    removeTimelineEntry,
    removeAdminTimelineEntry
  }: Props = $props();

  let timelineStatusFilter = $state<'all' | 'completed' | 'playing' | 'backlog' | 'wishlist' | 'dropped'>('all');

  const filteredTimelineLogs = $derived.by(() => {
    return userLogs.filter((log) => {
      return timelineStatusFilter === 'all' || log.status === timelineStatusFilter;
    });
  });

  const timelineGroups = $derived.by(() => {
    const groups = new Map<string, typeof userLogs>();
    for (const log of filteredTimelineLogs) {
      const date = new Date(log.createdAt);
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      const current = groups.get(key) || [];
      current.push(log);
      groups.set(key, current);
    }

    return Array.from(groups.entries()).map(([key, logs]) => {
      const [year, month] = key.split('-').map(Number);
      return {
        key,
        label: new Date(year, month - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }),
        logs: logs.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      };
    });
  });
</script>

<div class="space-y-6 text-left">
  <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
    <div>
      <h3 class="font-sans font-semibold text-[20px] text-[var(--color-text-primary)] tracking-tight">Timeline View</h3>
      <p class="font-sans text-[13px] text-[var(--color-text-secondary)]">A chronological history of logged activity.</p>
    </div>
    <div class="w-full sm:w-auto">
      <select
        bind:value={timelineStatusFilter}
        class="w-full sm:w-44 surface-card border border-[var(--color-border)] rounded-lg py-2 px-3 font-sans text-[13px] text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-border)] cursor-pointer shadow-sm"
      >
        <option value="all">All Statuses</option>
        <option value="completed">Completed</option>
        <option value="playing">Playing</option>
        <option value="backlog">Backlog</option>
        <option value="wishlist">Wishlist</option>
        <option value="dropped">Dropped</option>
      </select>
    </div>
  </div>

  {#if timelineGroups.length > 0}
    <div class="space-y-8">
      {#each timelineGroups as group (group.key)}
        <section class="space-y-4">
          <div class="flex items-center gap-3 border-l-2 border-[var(--color-border)] pl-3">
            <h4 class="font-sans text-[16px] font-semibold text-[var(--color-text-primary)] tracking-tight">{group.label}</h4>
            <span class="font-mono text-[11px] text-[var(--color-text-secondary)] bg-[var(--color-base-sunken)] px-2 py-0.5 rounded-md">{group.logs.length} entries</span>
          </div>
          <div class="space-y-3">
            {#each group.logs as log (log.id)}
              <FeedItem
                uri={log.id}
                cid={log.cid}
                user={log.user}
                game={log.game}
                status={log.status}
                rating={log.rating}
                review={log.review}
                spoiler={log.spoiler}
                hoursPlayed={log.hoursPlayed}
                platform={log.platform}
                recommended={log.recommended}
                difficulty={log.difficulty}
                replayCount={log.replayCount}
                wouldReplay={log.wouldReplay}
                mood={log.mood}
                createdAt={log.createdAt}
                postUri={log.postUri}
                likeCount={log.likeCount}
                repostCount={log.repostCount}
                viewerLike={log.viewerLike}
                viewerRepost={log.viewerRepost}
                onEdit={isEditableLog(log) ? openEditLogByUri : undefined}
                onDelete={removeTimelineEntry}
                onAdminDelete={removeAdminTimelineEntry}
              />
            {/each}
          </div>
        </section>
      {/each}
    </div>
  {:else}
    <div class="surface-card rounded-xl p-16 flex flex-col items-center justify-center gap-3 text-center shadow-sm">
      <span class="material-symbols-outlined text-[32px] text-[var(--color-text-tertiary)] mb-2">history</span>
      <p class="font-sans text-[14px] text-[var(--color-text-secondary)]">No timeline entries match the selected filters.</p>
    </div>
  {/if}
</div>
