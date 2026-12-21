<script lang="ts">
  import GameCard from '$lib/components/GameCard.svelte';
  import FeedItem from '$lib/components/FeedItem.svelte';

  interface Props {
    activeTab: 'completed' | 'playing' | 'backlog' | 'wishlist';
    libraryView: 'grid' | 'list';
    resolvedGamesMetadata: any[];
    completedGames: any[];
    playingGames: any[];
    backlogGames: any[];
    wishlistGames: any[];
    userLogs: any[];
    isOwnProfile: boolean;
    pendingDeleteUri: string | null;
    isEditableLog: (log: any) => boolean;
    getLogByUri: (uri: string) => any;
    openEditLogByUri: (uri: string) => void;
    handleDeleteLog: (uri: string) => Promise<void>;
    removeTimelineEntry: (uri: string) => void;
    removeAdminTimelineEntry: (uri: string) => void;
  }

  let {
    activeTab,
    libraryView,
    resolvedGamesMetadata,
    completedGames,
    playingGames,
    backlogGames,
    wishlistGames,
    userLogs,
    isOwnProfile,
    pendingDeleteUri,
    isEditableLog,
    getLogByUri,
    openEditLogByUri,
    handleDeleteLog,
    removeTimelineEntry,
    removeAdminTimelineEntry
  }: Props = $props();

  const activeGames = $derived.by(() =>
    activeTab === 'completed'
      ? completedGames
      : activeTab === 'playing'
        ? playingGames
        : activeTab === 'backlog'
          ? backlogGames
          : wishlistGames
  );

  const activeLogs = $derived.by(() =>
    activeTab === 'completed'
      ? userLogs.filter((log) => log.status === 'completed')
      : activeTab === 'playing'
        ? userLogs.filter((log) => log.status === 'playing')
        : activeTab === 'backlog'
        ? userLogs.filter((log) => log.status === 'backlog')
        : userLogs.filter((log) => log.status === 'wishlist')
  );

  function findSlug(gameId: string) {
    return resolvedGamesMetadata.find((game) => String(game.id) === String(gameId))?.slug;
  }
</script>

{#if libraryView === 'list' && activeLogs.length > 0}
  <div class="space-y-3">
    {#each activeLogs as log (log.id)}
      <FeedItem
        uri={log.id}
        cid={log.cid}
        user={log.user}
        game={{ ...log.game, slug: findSlug(log.game.id) }}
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
{:else if activeGames.length > 0}
  <div
    class={activeTab === 'completed'
      ? 'grid grid-cols-[repeat(auto-fill,minmax(8rem,9.5rem))] justify-start gap-3 sm:grid-cols-[repeat(auto-fill,minmax(9rem,10.75rem))] sm:gap-4'
      : 'grid grid-cols-[repeat(auto-fill,minmax(8rem,9.5rem))] justify-start gap-3 sm:grid-cols-[repeat(auto-fill,minmax(8.75rem,10.25rem))] sm:gap-4'}
  >
    {#each activeGames as game (game.uri)}
      <div class="surface-card border border-[var(--color-border)] rounded-xl hover:shadow-md transition-shadow text-left {activeTab === 'completed' ? 'p-3' : 'p-3.5'}">
        {#if isOwnProfile}
          <div class="mb-3 flex justify-end gap-3">
            {#if isEditableLog(getLogByUri(game.uri))}
              <button
                onclick={() => openEditLogByUri(game.uri)}
                class="font-sans text-[12px] font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] transition-colors cursor-pointer"
              >
                Edit
              </button>
            {/if}
            <button
              onclick={() => handleDeleteLog(game.uri)}
              class="font-sans text-[12px] font-medium cursor-pointer transition-colors {pendingDeleteUri === game.uri ? 'text-red-500 hover:text-red-600' : 'text-red-400 hover:text-red-500'}"
            >
              {pendingDeleteUri === game.uri ? 'Confirm' : 'Delete'}
            </button>
          </div>
        {/if}
        <GameCard
          id={game.id}
          slug={game.slug}
          title={game.title}
          coverUrl={game.coverUrl}
          rating={game.rating}
          releaseYear={game.releaseYear}
          metaLabel={game.metaLabel}
          summary={game.summary}
          genres={game.genres}
          platforms={game.platforms}
        />
      </div>
    {/each}
  </div>
{:else}
  <div class="surface-card rounded-xl p-16 border border-[var(--color-border)] text-center flex flex-col items-center justify-center gap-3 shadow-sm">
    <span class="material-symbols-outlined text-[32px] text-[var(--color-text-tertiary)] mb-2">stadia_controller</span>
    <h3 class="font-sans text-[16px] font-semibold text-[var(--color-text-primary)]">No games found</h3>
    <p class="font-sans text-[14px] text-[var(--color-text-secondary)]">No games listed under this status yet.</p>
  </div>
{/if}
