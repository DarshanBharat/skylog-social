<script lang="ts">
  import { onMount } from 'svelte';
  import { auth } from '$lib/atproto/auth.svelte';
  import { userLogs } from '$lib/atproto/userLogs.svelte';
  import GameCard from '$lib/components/GameCard.svelte';
  import { applyReadableLogoForeground } from '$lib/logoContrast';
  import type { Game } from '$lib/igdb/types';
  import { getProxiedIgdbImageUrl } from '$lib/urlSecurity';

  let { data } = $props();

  const games = $derived(data.games as Game[]);
  const companyName = $derived(data.companyName as string);
  const role = $derived(data.role as 'developer' | 'publisher' | 'company');
  const logoUrl = $derived(data.logoUrl as string);

  onMount(async () => {
    if (auth.user?.authenticated) {
      await userLogs.ensureLoaded();
    }
  });

  $effect(() => {
    const did = auth.user?.did;
    const isAuthed = auth.user?.authenticated;

    if (did && isAuthed) {
      userLogs.ensureLoaded();
    } else {
      userLogs.invalidate();
    }
  });

  const userLogIndex = $derived(userLogs.index);
  const roleLabel = $derived(
    role === 'developer' ? 'Developer' : role === 'publisher' ? 'Publisher' : 'Company'
  );
  const introCopy = $derived(
    role === 'developer'
      ? 'Games this studio has built across the catalog.'
      : role === 'publisher'
        ? 'Games this publisher has brought to players.'
        : 'Games connected to this company.'
  );

  function getUserPrimaryStatus(gameId: string): 'playing' | 'completed' | 'dropped' | 'backlog' | 'wishlist' | undefined {
    const entry = userLogIndex[String(gameId)];
    if (!entry || entry.statuses.length === 0) return undefined;

    const priority: Array<'playing' | 'completed' | 'dropped' | 'backlog' | 'wishlist'> = [
      'playing',
      'completed',
      'backlog',
      'wishlist',
      'dropped'
    ];

    return priority.find((status) => entry.statuses.includes(status)) ?? entry.statuses[0];
  }

  function getUserStatusLabel(gameId: string): string | undefined {
    const entry = userLogIndex[String(gameId)];
    if (!entry || entry.statuses.length === 0) return undefined;
    if (entry.statuses.includes('wishlist')) return 'Wishlisted';
    if (entry.statuses.includes('backlog')) return 'Backlog';
    if (entry.statuses.includes('playing')) return 'Playing';
    if (entry.statuses.includes('completed')) return 'Completed';
    if (entry.statuses.includes('dropped')) return 'Dropped';
    return undefined;
  }

  function getProxiedUrl(imageUrl: string) {
    return getProxiedIgdbImageUrl(imageUrl, 'logo_med') || '';
  }

  function getInitials(name: string) {
    return name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || '')
      .join('');
  }

  function handleLogoError(e: Event) {
    const img = e.currentTarget as HTMLImageElement;
    img.classList.remove('logo-inverted');

    if (img.src.includes('t_logo_med')) {
      img.src = img.src.replace('t_logo_med', 't_thumb');
    } else {
      img.style.display = 'none';
    }
  }

  function handleLogoLoad(e: Event) {
    if (role !== 'developer' && role !== 'publisher') return;

    applyReadableLogoForeground(e.currentTarget as HTMLImageElement);
  }

  function attachLogoListeners(node: HTMLImageElement) {
    node.addEventListener('load', handleLogoLoad);
    node.addEventListener('error', handleLogoError);
    return {
      destroy() {
        node.removeEventListener('load', handleLogoLoad);
        node.removeEventListener('error', handleLogoError);
      }
    };
  }

  const averageRating = $derived.by(() => {
    const ratedGames = games.filter((game) => (game.rating || 0) > 0);
    if (ratedGames.length === 0) return null;
    const total = ratedGames.reduce((sum, game) => sum + (game.rating || 0), 0);
    return (total / ratedGames.length / 20).toFixed(1);
  });

  const releaseRange = $derived.by(() => {
    const years = games.map((game) => game.releaseYear).filter((year) => !!year);
    if (years.length === 0) return null;
    return {
      first: Math.min(...years),
      latest: Math.max(...years)
    };
  });

  const topGenres = $derived.by(() => {
    const counts = new Map<string, number>();
    for (const game of games) {
      for (const genre of game.genres || []) {
        counts.set(genre, (counts.get(genre) || 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);
  });

  const topPlatforms = $derived.by(() => {
    const counts = new Map<string, number>();
    for (const game of games) {
      for (const platform of game.platforms || []) {
        counts.set(platform, (counts.get(platform) || 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);
  });
</script>

<svelte:head>
  <title>{companyName ? `${companyName} (${roleLabel})` : 'Company Details'} | skylog</title>
  <meta name="description" content="View games developed or published by {companyName} on skylog." />
</svelte:head>

<div class="space-y-8">
  <div class="rounded-[1.75rem] border border-white/8 bg-[radial-gradient(circle_at_top_left,_rgba(174,240,220,0.16),_transparent_34%),linear-gradient(180deg,#161922,#101218)] p-6 md:p-8 shadow-[0_28px_70px_rgba(0,0,0,0.26)]">
    <div class="flex flex-col gap-6 md:flex-row md:items-start md:justify-between">
      <div class="flex items-start gap-4 md:gap-5 min-w-0">
        {#if logoUrl}
          <img
            src={getProxiedUrl(logoUrl)}
            alt={companyName}
            class="h-16 md:h-20 w-auto max-w-[12rem] rounded-md border border-white/10 bg-black/30 object-contain p-3 shrink-0"
            use:attachLogoListeners
          />
        {:else}
          <div class="h-16 w-16 md:h-20 md:w-20 rounded-md border border-white/10 bg-black/30 flex items-center justify-center font-mono text-[20px] md:text-[24px] text-[#f38020] shrink-0">
            {getInitials(companyName)}
          </div>
        {/if}

        <div class="space-y-2 min-w-0">
          <div class="flex flex-wrap items-center gap-2">
            <span class="rounded-full border border-[#f38020]/20 bg-[#f38020]/10 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.18em] text-[#f38020]">
              {roleLabel}
            </span>
            <a
              href="/games/search"
              class="rounded-full border border-white/10 bg-white/5 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.18em] text-[#c6cfde] hover:text-white transition-colors"
            >
              Back To Games
            </a>
          </div>

          <div class="space-y-1">
            <h1 class="font-sans text-[28px] md:text-[40px] font-bold tracking-[-0.06em] text-white break-words">{companyName}</h1>
            <p class="font-sans text-[14px] text-[#bfc9c4] max-w-2xl">{introCopy}</p>
          </div>
        </div>
      </div>

      <div class="grid w-full grid-cols-1 gap-3 sm:grid-cols-2 md:min-w-[18rem] md:w-auto">
        <div class="rounded-md border border-white/8 bg-black/20 p-4">
          <div class="font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-500">Games</div>
          <div class="mt-2 font-sans text-[24px] font-bold text-white">{games.length}</div>
        </div>
        <div class="rounded-md border border-white/8 bg-black/20 p-4">
          <div class="font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-500">Avg Rating</div>
          <div class="mt-2 font-sans text-[24px] font-bold text-white">{averageRating ?? '-'}</div>
        </div>
        <div class="rounded-md border border-white/8 bg-black/20 p-4">
          <div class="font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-500">First Release</div>
          <div class="mt-2 font-sans text-[20px] font-bold text-white">{releaseRange?.first ?? '-'}</div>
        </div>
        <div class="rounded-md border border-white/8 bg-black/20 p-4">
          <div class="font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-500">Latest Release</div>
          <div class="mt-2 font-sans text-[20px] font-bold text-white">{releaseRange?.latest ?? '-'}</div>
        </div>
      </div>
    </div>
  </div>

  <div class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
    <div class="space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-4">
        <h2 class="font-sans text-[22px] md:text-[28px] font-bold tracking-[-0.05em] text-white">{roleLabel} Catalog</h2>
        <span class="font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-500">{games.length} titles</span>
      </div>

      {#if games.length > 0}
        <div class="grid grid-cols-[repeat(auto-fit,minmax(8.5rem,1fr))] gap-4 sm:gap-6">
          {#each games as game (game.id)}
            <GameCard
              id={game.id}
              title={game.title}
              coverUrl={game.coverUrl}
              releaseYear={game.releaseYear}
              rating={game.rating}
              status={getUserPrimaryStatus(game.id)}
              statusLabelOverride={getUserStatusLabel(game.id)}
              summary={game.summary}
              genres={game.genres}
              platforms={game.platforms}
            />
          {/each}
        </div>
      {:else}
        <div class="rounded-[1.5rem] border border-white/8 bg-[#161922] p-10 text-center">
          <h3 class="font-sans text-[18px] font-bold text-white">No games found</h3>
          <p class="mt-2 font-sans text-[13px] text-[#bfc9c4]">This page does not have any indexed titles yet.</p>
        </div>
      {/if}
    </div>

    <aside class="space-y-4">
      <div class="rounded-[1.5rem] border border-white/8 bg-[#161922] p-5">
        <h3 class="font-sans text-[16px] font-bold text-white">Top Genres</h3>
        <div class="mt-4 flex flex-wrap gap-2">
          {#if topGenres.length > 0}
            {#each topGenres as [genre, count]}
              <span class="rounded-full border border-white/10 bg-white/5 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.16em] text-[#d0d7e4]">
                {genre} - {count}
              </span>
            {/each}
          {:else}
            <span class="font-sans text-[13px] text-[#bfc9c4]">No genre data yet.</span>
          {/if}
        </div>
      </div>

      <div class="rounded-[1.5rem] border border-white/8 bg-[#161922] p-5">
        <h3 class="font-sans text-[16px] font-bold text-white">Top Platforms</h3>
        <div class="mt-4 space-y-2">
          {#if topPlatforms.length > 0}
            {#each topPlatforms as [platform, count]}
              <div class="flex items-center justify-between rounded-md border border-white/8 bg-black/20 px-3 py-2">
                <span class="font-sans text-[13px] text-white truncate">{platform}</span>
                <span class="font-mono text-[10px] uppercase tracking-[0.16em] text-[#f38020]">{count}</span>
              </div>
            {/each}
          {:else}
            <span class="font-sans text-[13px] text-[#bfc9c4]">No platform data yet.</span>
          {/if}
        </div>
      </div>
    </aside>
  </div>
</div>
