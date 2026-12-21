<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import { auth } from '$lib/atproto/auth.svelte';
  import { userLogs } from '$lib/atproto/userLogs.svelte';
  import type { Game } from '$lib/igdb/types';
  import GameCard from '$lib/components/GameCard.svelte';
  import { goto } from '$app/navigation';
  import { toast } from '$lib/toast.svelte';
  import { readCachedValue, writeCachedValue } from '$lib/browser/cache';
  import { SKYLOG_COLLECTIONS } from '$lib/atproto/collections';
  import { registerManagedAtprotoRecord } from '$lib/atproto/managedRecords';
  import { getGameHref } from '$lib/games';
  import { loginForGame } from '$lib/loginReturn';
  import { getReviewEntryUrl } from '$lib/siteLinks';
  import { buildBlueskyEmbedDescription, buildBlueskyPostText } from '$lib/blueskyPostText';


  let { data } = $props();

  const POPULAR_CACHE_TTL = 1000 * 60 * 60 * 6;
  const SEARCH_CACHE_TTL = 1000 * 60 * 30;
  const BROWSE_FALLBACK_POOL_SIZE = 240;
  const PAGE_SIZE = 24;
  let currentPage = $state(1);
  const POPULAR_CACHE_KEY_RECENT = 'skylog_popular_cache_recent_v7';
  const POPULAR_CACHE_KEY_ALLTIME = 'skylog_popular_cache_alltime_v7';

  import { untrack } from 'svelte';
  let games = $state<Game[]>(untrack(() => data.initialGames ?? []));
  let recentReleasesPool = $state<Game[]>(untrack(() => data.initialRecentGames ?? data.initialGames ?? []));
  let allTimePool = $state<Game[]>(untrack(() => data.initialAllTimeGames ?? []));
  let recentGames = $state<Game[]>([]);
  let searchQuery = $state(untrack(() => data.initialQuery ?? ''));
  let selectedGenre = $state('All');
  let selectedPlatform = $state('All');
  let selectedSort = $state<'hottest' | 'relevance' | 'release-desc' | 'release-asc' | 'rating-desc' | 'title-asc'>('hottest');
  let hideLogged = $state(false);
  let hideWishlist = $state(false);
  let releaseYearMin = $state('');
  let releaseYearMax = $state('');
  let isRecentSectionCollapsed = $state(true);
  let searchAbortController: AbortController | null = null;

  $effect(() => {
    games = data.initialGames ?? [];
    recentReleasesPool = data.initialRecentGames ?? data.initialGames ?? [];
    allTimePool = data.initialAllTimeGames ?? [];
  });

  $effect(() => {
    searchQuery = data.initialQuery ?? '';
  });

  let isLoadingPopular = $state(false);

  // When switching to Relevance while not searching, ensure allTimePool is loaded if empty
  $effect(() => {
    if (!searchQuery && selectedSort === 'relevance' && allTimePool.length === 0) {
      loadPopularGames('All Time');
    }
    if (!searchQuery && selectedSort === 'hottest' && recentReleasesPool.length === 0) {
      loadPopularGames('Recent Releases');
    }
  });

  // Read URL search params on mount and perform live IGDB search when present
  onMount(async () => {
    const stored = localStorage.getItem('skylog_recent_games');
    if (stored) {
      try {
        recentGames = JSON.parse(stored);
      } catch (e) {
        console.warn('Failed to parse recent games:', e);
      }
    }

    if (!data.initialGames?.length) {
      if (searchQuery) {
        await performIGDBSearch(searchQuery);
      } else {
        await loadPopularGames('Recent Releases');
      }
    }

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

  async function loadPopularGames(filter: 'Recent Releases' | 'All Time' = 'Recent Releases') {
    isLoadingPopular = true;
    const cacheKey = filter === 'Recent Releases' ? POPULAR_CACHE_KEY_RECENT : POPULAR_CACHE_KEY_ALLTIME;
    const cached = readCachedValue<Game[]>(cacheKey);
    if (cached) {
      if (filter === 'Recent Releases') {
        recentReleasesPool = cached;
      } else {
        allTimePool = cached;
      }
      games = cached;
    }

    try {
      const res = await fetch(`/api/igdb/popular?limit=${BROWSE_FALLBACK_POOL_SIZE}&filter=${encodeURIComponent(filter)}`);
      if (!res.ok) throw new Error(`Failed to load popular games: ${res.status}`);
      const freshGames: Game[] = await res.json();
      if (freshGames.length > 0) {
        if (filter === 'Recent Releases') {
          recentReleasesPool = freshGames;
        } else {
          allTimePool = freshGames;
        }
        games = freshGames;
        writeCachedValue(cacheKey, freshGames, POPULAR_CACHE_TTL);
      }
    } catch (err: any) {
      console.error(`Failed to load ${filter} games in background`, err);
      if (games.length === 0) {
        games = [];
      }
    } finally {
      isLoadingPopular = false;
    }
  }

  let searchTimeout: any = null;

  async function performIGDBSearch(q: string) {
    if (!q) {
      await loadPopularGames();
      return;
    }

    const normalizedQuery = q.trim().toLowerCase();
    const cacheKey = `skylog_igdb_search_v3_${normalizedQuery}`;
    const cached = readCachedValue<Game[]>(cacheKey);
    if (cached) {
      games = cached;
    }

    searchAbortController?.abort();
    searchAbortController = new AbortController();

    try {
      const res = await fetch(`/api/igdb/search?q=${encodeURIComponent(q)}&limit=50`, {
        signal: searchAbortController.signal
      });
      const text = await res.text();
      if (!res.ok) {
        console.error('IGDB search failed', res.status, text);
        toast.show(`Search failed: ${res.status}`, 'error');
        return;
      }
      let results: Game[];
      try {
        results = JSON.parse(text);
      } catch (e) {
        console.error('Invalid JSON from IGDB search API', text);
        toast.show('Search failed: invalid server response', 'error');
        return;
      }
      games = results;
      writeCachedValue(cacheKey, results, SEARCH_CACHE_TTL);
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
      console.error('IGDB search failed', err);
      toast.show('Search failed: ' + (err.message || String(err)), 'error');
    }
  }

  function triggerSearch() {
    clearTimeout(searchTimeout);
    searchTimeout = setTimeout(() => {
      performIGDBSearch(searchQuery);
    }, 400);
  }

  function clearRecentGames() {
    recentGames = [];
    localStorage.removeItem('skylog_recent_games');
    toast.show('Cleared recent games.', 'success');
  }

  onDestroy(() => {
    clearTimeout(searchTimeout);
    searchAbortController?.abort();
  });

  // Active base catalog: in search mode use search results; when browsing, switch between Recent Releases and All-Time based on sort
  const activeBaseGames = $derived.by(() => {
    if (searchQuery.trim()) {
      return games;
    }
    if (selectedSort === 'relevance') {
      return allTimePool.length > 0 ? allTimePool : games;
    }
    return recentReleasesPool.length > 0 ? recentReleasesPool : games;
  });

  // Extract platforms & genres (derived from active catalog in Svelte 5)
  const allPlatforms = $derived(['All', ...Array.from(new Set(activeBaseGames.flatMap(g => g.platforms || [])))]);
  const allGenres = $derived(['All', ...Array.from(new Set(activeBaseGames.flatMap(g => g.genres || [])))]);
  const userLogIndex = $derived(userLogs.index);
  const hasActiveFilters = $derived(
    searchQuery.trim().length > 0 ||
    selectedGenre !== 'All' ||
    selectedPlatform !== 'All' ||
    selectedSort !== 'hottest' ||
    hideLogged ||
    hideWishlist ||
    releaseYearMin !== '' ||
    releaseYearMax !== ''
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


  // Reactive filtering
  const filteredGames = $derived.by(() => {
    const minYear = releaseYearMin ? parseInt(releaseYearMin, 10) : null;
    const maxYear = releaseYearMax ? parseInt(releaseYearMax, 10) : null;

    const filtered = activeBaseGames.filter(game => {
      const matchesGenre = selectedGenre === 'All' || game.genres.includes(selectedGenre);
      const matchesPlatform = selectedPlatform === 'All' || game.platforms.includes(selectedPlatform);
      const matchesMinYear = minYear === null || (!!game.releaseYear && game.releaseYear >= minYear);
      const matchesMaxYear = maxYear === null || (!!game.releaseYear && game.releaseYear <= maxYear);

      const logEntry = userLogIndex[String(game.id)];
      const isLogged = !!logEntry;
      const isWishlisted = !!logEntry && logEntry.statuses.includes('wishlist');

      if (hideLogged && isLogged) return false;
      if (hideWishlist && isWishlisted) return false;

      return matchesGenre && matchesPlatform && matchesMinYear && matchesMaxYear;
    });

    return filtered.toSorted((a, b) => {
      switch (selectedSort) {
        case 'release-desc': {
          const dateA = a.firstReleaseDate ?? (a.releaseYear ? Math.floor(new Date(a.releaseYear, 0, 1).getTime() / 1000) : 0);
          const dateB = b.firstReleaseDate ?? (b.releaseYear ? Math.floor(new Date(b.releaseYear, 0, 1).getTime() / 1000) : 0);
          return (dateB - dateA) || a.title.localeCompare(b.title);
        }
        case 'release-asc': {
          const dateA = a.firstReleaseDate ?? (a.releaseYear ? Math.floor(new Date(a.releaseYear, 0, 1).getTime() / 1000) : Number.MAX_SAFE_INTEGER);
          const dateB = b.firstReleaseDate ?? (b.releaseYear ? Math.floor(new Date(b.releaseYear, 0, 1).getTime() / 1000) : Number.MAX_SAFE_INTEGER);
          return (dateA - dateB) || a.title.localeCompare(b.title);
        }
        case 'rating-desc':
          return (b.rating || 0) - (a.rating || 0) || a.title.localeCompare(b.title);
        case 'title-asc':
          return a.title.localeCompare(b.title);
        case 'hottest': {
          // When browsing without search query, maintain IGDB's exact Recent Releases total_rating_count popularity ranking
          if (!searchQuery.trim()) {
            return 0;
          }
          // When searching, prioritize recent releases and weight by rating
          const nowSec = Math.floor(Date.now() / 1000);
          const getHottestScore = (g: any) => {
            const date = g.firstReleaseDate ?? (g.releaseYear ? Math.floor(new Date(g.releaseYear, 0, 1).getTime() / 1000) : 0);
            const ageDays = Math.max(0, (nowSec - date) / (24 * 3600));
            const recencyMultiplier = ageDays < 90 ? 10 : ageDays < 180 ? 6 : ageDays < 365 ? 3 : ageDays < 730 ? 1 : 0.01;
            const rankScore = g.rating || 50;
            return rankScore * recencyMultiplier;
          };
          return getHottestScore(b) - getHottestScore(a) || a.title.localeCompare(b.title);
        }
        case 'relevance':
        default:
          return 0;
      }
    });
  });

  const totalPages = $derived(Math.max(1, Math.ceil(filteredGames.length / PAGE_SIZE)));
  const visiblePage = $derived(Math.min(currentPage, totalPages));
  const pageStart = $derived((visiblePage - 1) * PAGE_SIZE);
  const paginatedGames = $derived(filteredGames.slice(pageStart, pageStart + PAGE_SIZE));

  $effect(() => {
    // Reset pagination when the user changes the catalog or its filters.
    void [searchQuery, selectedGenre, selectedPlatform, selectedSort, hideLogged, hideWishlist, releaseYearMin, releaseYearMax];
    currentPage = 1;
  });

  function changePage(nextPage: number) {
    currentPage = Math.max(1, Math.min(nextPage, totalPages));
    document.getElementById('game-results')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // Logging modal state
  let activeLoggingGame = $state<Game | null>(null);
  let isModalOpen = $state(false);
  let LoggingModal = $state<any>(null);

  async function loadLoggingModal() {
    LoggingModal ??= (await import('$lib/components/LoggingModal.svelte')).default;
  }

  async function openLoggingModal(game: Game) {
    await auth.restorePromise;
    if (!auth.user?.authenticated) {
      goto(loginForGame(getGameHref(game)));
      return;
    }
    await loadLoggingModal();
    activeLoggingGame = game;
    isModalOpen = true;
  }

  function createHorizontalCardBlob(imageUrl: string): Promise<Blob> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const width = 1200, height = 630;
        canvas.width = width; canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) { reject(new Error('No 2d context')); return; }
        const imgAspect = img.width / img.height;
        const canvasAspect = width / height;
        let bgW = width, bgH = height, bgX = 0, bgY = 0;
        if (imgAspect > canvasAspect) { bgW = height * imgAspect; bgX = (width - bgW) / 2; }
        else { bgH = width / imgAspect; bgY = (height - bgH) / 2; }
        try { ctx.filter = 'blur(40px)'; } catch (e) {}
        ctx.drawImage(img, bgX, bgY, bgW, bgH);
        try { ctx.filter = 'none'; } catch (e) {}
        ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(0, 0, width, height);
        const padY = 50, targetH = height - padY * 2, targetW = targetH * imgAspect;
        const targetX = (width - targetW) / 2;
        ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 30; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 10;
        ctx.fillStyle = '#0A0A0A'; ctx.fillRect(targetX, padY, targetW, targetH);
        ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0;
        ctx.drawImage(img, targetX, padY, targetW, targetH);
        ctx.strokeStyle = 'rgba(255,255,255,0.15)'; ctx.lineWidth = 2; ctx.strokeRect(targetX, padY, targetW, targetH);
        canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('toBlob failed')), 'image/jpeg', 0.85);
      };
      img.onerror = reject;
      img.src = imageUrl;
    });
  }

  async function saveGameLog(data: {
    status: 'playing' | 'completed' | 'dropped' | 'backlog' | 'wishlist';
    rating: number;
    review: string;
    spoiler: boolean;
    recommended: boolean | null;
    difficulty: string;
    replayCount: number | null;
    wouldReplay: boolean | null;
    mood: string;
    startDate: string | null;
    endDate: string | null;
    completionDate: string | null;
    hoursPlayed: number | null;
    shareToBluesky: boolean;
    platform: string;
  }) {
    if (!activeLoggingGame || !auth.user) return;
    await auth.restorePromise;
    if (!(await auth.ensureWritableSession())) {
      toast.show('Please sign in again before saving logs.', 'error');
      goto('/login');
      return;
    }
    // Close modal immediately for a responsive feel
    isModalOpen = false;
    const gameToLog = activeLoggingGame;
    activeLoggingGame = null;

    try {
      if (auth.canWriteRepo) {
        const agent = auth.agent;
        const normalizedHoursPlayed = data.status === 'wishlist' ? undefined : data.hoursPlayed || undefined;
        const record = {
          $type: SKYLOG_COLLECTIONS.gameLog,
          gameId: gameToLog.id,
          gameTitle: gameToLog.title,
          gamePoster: gameToLog.coverUrl,
          status: data.status,
          rating: data.rating > 0 ? data.rating : undefined,
          review: data.review || undefined,
          spoiler: data.spoiler || undefined,
          recommended: data.recommended ?? undefined,
          difficulty: data.difficulty || undefined,
          replayCount: data.replayCount || undefined,
          wouldReplay: data.wouldReplay ?? undefined,
          mood: data.mood || undefined,
          startDate: data.startDate || undefined,
          endDate: data.endDate || undefined,
          completionDate: data.endDate || data.completionDate || undefined,
          hoursPlayed: normalizedHoursPlayed,
          platform: data.platform || undefined,
          createdAt: new Date().toISOString()
        };

        const createRes = await agent.api.com.atproto.repo.createRecord({
          repo: auth.user.did,
          collection: SKYLOG_COLLECTIONS.gameLog,
          record
        });
        await registerManagedAtprotoRecord({
          uri: createRes.data.uri,
          cid: createRes.data.cid,
          subjectType: 'game_log',
          recordValue: record,
          createdAt: record.createdAt
        });

        if (data.shareToBluesky) {
          const statusEmoji = {
            playing: '🎮 Playing:',
            completed: '🏆 Completed:',
            dropped: '❌ Dropped:',
            backlog: '📥 Added to Backlog:',
            wishlist: '💜 Added to Wishlist:',
          }[data.status];
          const stars = data.rating ? '⭐'.repeat(Math.round(data.rating / 2)) : '';
          const hoursText = normalizedHoursPlayed ? `\n⏱️ Playtime: ${normalizedHoursPlayed}h` : '';
          const platformText = data.platform ? `\n🎮 Platform: ${data.platform}` : '';
          const diffText = data.difficulty ? `\n⚔️ Difficulty: ${data.difficulty}` : '';
          const recText = data.recommended !== null ? `\n👍 Recommended: ${data.recommended ? 'Yes' : 'No'}` : '';
          const replayText = data.replayCount ? `\n🔄 Replayed: ${data.replayCount}x` : '';
          const wouldReplayText = data.wouldReplay !== null ? `\n🔁 Would Replay: ${data.wouldReplay ? 'Yes' : 'No'}` : '';
          const moodText = data.mood ? `\n✨ Vibe: ${data.mood}` : '';
          const postText = `${statusEmoji} ${gameToLog.title} ${stars}${hoursText}${platformText}${diffText}${recText}${replayText}${wouldReplayText}${moodText}\n\n"${data.review || ''}"\n\n#skylog`;

          const reviewUrl = getReviewEntryUrl({
            handle: auth.user.handle,
            recordUri: createRes.data.uri,
            currentOrigin: window.location.origin
          });
          const safePostText = buildBlueskyPostText({
            status: data.status,
            gameTitle: gameToLog.title,
            rating: data.rating,
            review: data.review,
            hoursPlayed: normalizedHoursPlayed,
            platform: data.platform,
            recommended: data.recommended,
            difficulty: data.difficulty,
            replayCount: data.replayCount,
            wouldReplay: data.wouldReplay,
            mood: data.mood,
            gameUrl: reviewUrl
          });

          let embed: any = undefined;
          if (gameToLog.coverUrl) {
            try {
              const proxiedUrl = `${window.location.origin}/api/proxy/image?url=${encodeURIComponent(gameToLog.coverUrl)}`;
              let finalBlob: Blob;
              try {
                finalBlob = await createHorizontalCardBlob(proxiedUrl);
              } catch (canvasErr) {
                const imgRes = await fetch(proxiedUrl);
                finalBlob = await imgRes.blob();
              }
              const uploadRes = await agent.uploadBlob(finalBlob, { encoding: finalBlob.type });
              const statusText = { playing: 'Playing', completed: 'Completed', dropped: 'Dropped', backlog: 'Backlog', wishlist: 'Wishlist' }[data.status];
              const ratingDesc = data.rating ? `${(data.rating / 2).toFixed(1)}/5` : '';
              const hoursDesc = data.hoursPlayed ? `${data.hoursPlayed}h` : '';
              const details = [statusText, ratingDesc ? `⭐ ${ratingDesc}` : null, hoursDesc ? `⏱️ ${hoursDesc}` : null, data.review ? `"${data.review}"` : null].filter(Boolean).join(' | ');
              embed = {
                $type: 'app.bsky.embed.external',
                external: {
                  uri: reviewUrl,
                  title: `${gameToLog.title} - ${statusText}`,
                  description: buildBlueskyEmbedDescription({
                    status: data.status,
                    gameTitle: gameToLog.title,
                    rating: data.rating,
                    review: data.review,
                    hoursPlayed: normalizedHoursPlayed,
                    platform: data.platform
                  }),
                  thumb: uploadRes.data.blob
                }
              };
            } catch (err) {
              console.warn('Failed to upload thumbnail to Bluesky:', err);
            }
          }

          const postRes = await agent.post({
            text: safePostText || postText.substring(0, 300),
            embed,
            createdAt: new Date().toISOString()
          });
          await registerManagedAtprotoRecord({
            uri: postRes.uri,
            cid: postRes.cid,
            subjectType: 'bluesky_post',
            recordValue: {
              text: safePostText || postText.substring(0, 300),
              embed,
              createdAt: new Date().toISOString()
            }
          });
        }
      }
      userLogs.invalidate();
      await userLogs.ensureLoaded(true);
      toast.show(`Logged "${gameToLog.title}" successfully!`, 'success');
    } catch (e: any) {
      toast.show(`Failed to save log: ${e.message}`, 'error');
    }
  }
</script>

<svelte:head>
  <title>{searchQuery ? `Search: "${searchQuery}"` : 'Browse & Search Games'} | skylog</title>
  <meta name="description" content="Search the skylog game database, filter by genres, platforms, and release years." />
</svelte:head>

<div class="space-y-6 lg:space-y-8 pt-6 lg:pt-8">
  

  <div class="flex flex-col lg:flex-row gap-6 lg:gap-8 items-start relative w-full max-w-[1600px] mx-auto">
    
    <!-- Left Sidebar (Filters) -->
    <aside class="hidden lg:flex flex-col gap-7 sticky top-[5.5rem] w-[16rem] shrink-0 surface-card p-5 rounded-3xl border shadow-sm z-10 max-h-[calc(100vh-7rem)] overflow-y-auto custom-scrollbar">
      
      {#if auth.user?.authenticated}
      <!-- Filters -->
      <div class="space-y-3">
        <h3 class="font-sans font-bold text-[12px] uppercase tracking-widest text-[var(--color-text-tertiary)]">Filters</h3>
        <label class="flex items-center justify-between cursor-pointer group">
          <span class="font-sans text-[14px] font-semibold text-[var(--color-text-secondary)] group-hover:text-[var(--color-text-primary)] transition-colors">Hide Logged</span>
          <input type="checkbox" bind:checked={hideLogged} class="w-4 h-4 rounded-[4px] bg-[var(--color-base-sunken)] border-[var(--color-border)] text-blue-500 focus:ring-0 cursor-pointer" />
        </label>
        <label class="flex items-center justify-between cursor-pointer group">
          <span class="font-sans text-[14px] font-semibold text-[var(--color-text-secondary)] group-hover:text-[var(--color-text-primary)] transition-colors">Hide Wishlist</span>
          <input type="checkbox" bind:checked={hideWishlist} class="w-4 h-4 rounded-[4px] bg-[var(--color-base-sunken)] border-[var(--color-border)] text-blue-500 focus:ring-0 cursor-pointer" />
        </label>
      </div>
      {/if}

      <!-- Sort -->
      <div class="space-y-3">
        <h3 class="font-sans font-bold text-[12px] uppercase tracking-widest text-[var(--color-text-tertiary)]">Sort</h3>
        <div class="relative">
          <select
            bind:value={selectedSort}
            aria-label="Sort by"
            class="w-full appearance-none bg-[var(--color-base-sunken)] border border-[var(--color-border)] rounded-xl py-2 px-3 font-sans text-[13px] font-semibold text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[#f38020]/30 cursor-pointer"
          >
            <option value="hottest">Sort: Hottest</option>
            <option value="relevance">Relevance</option>
            <option value="release-desc">Newest</option>
            <option value="release-asc">Oldest</option>
            <option value="rating-desc">Top Rated</option>
            <option value="title-asc">Title (A-Z)</option>
          </select>
          <span class="material-symbols-outlined absolute right-3 top-2.5 text-[16px] text-[var(--color-text-tertiary)] pointer-events-none">expand_more</span>
        </div>
      </div>

      <!-- Year -->
      <div class="space-y-3">
        <h3 class="font-sans font-bold text-[12px] uppercase tracking-widest text-[var(--color-text-tertiary)]">Year</h3>
        <div class="flex items-center gap-2">
          <input type="number" min="1970" max="2100" bind:value={releaseYearMin} placeholder="From" class="w-full bg-[var(--color-base-sunken)] border border-[var(--color-border)] rounded-xl py-2 px-3 font-mono text-[12px] text-[var(--color-text-primary)] placeholder-[var(--color-text-tertiary)] focus:outline-none focus:ring-2 focus:ring-[#f38020]/30" />
          <span class="text-[var(--color-text-tertiary)]">-</span>
          <input type="number" min="1970" max="2100" bind:value={releaseYearMax} placeholder="To" class="w-full bg-[var(--color-base-sunken)] border border-[var(--color-border)] rounded-xl py-2 px-3 font-mono text-[12px] text-[var(--color-text-primary)] placeholder-[var(--color-text-tertiary)] focus:outline-none focus:ring-2 focus:ring-[#f38020]/30" />
        </div>
      </div>

      <!-- Genres -->
      <div class="space-y-3">
        <h3 class="font-sans font-bold text-[12px] uppercase tracking-widest text-[var(--color-text-tertiary)]">Genres</h3>
        <div class="flex flex-wrap gap-1.5 max-h-[160px] overflow-y-auto pr-1 custom-scrollbar">
          <button onclick={() => selectedGenre = 'All'} class="px-2.5 py-1 rounded-md font-sans text-[11px] font-semibold border transition-all cursor-pointer {selectedGenre === 'All' ? 'bg-[var(--color-text-primary)] text-[var(--color-base-surface)] border-[var(--color-text-primary)]' : 'bg-transparent text-[var(--color-text-secondary)] border-[var(--color-border)] hover:border-[var(--color-border-strong)]'}">All</button>
          {#each allGenres.filter(g => g !== 'All') as genre}
            <button onclick={() => selectedGenre = genre} class="px-2.5 py-1 rounded-md font-sans text-[11px] font-semibold border transition-all cursor-pointer {selectedGenre === genre ? 'bg-[var(--color-text-primary)] text-[var(--color-base-surface)] border-[var(--color-text-primary)]' : 'bg-transparent text-[var(--color-text-secondary)] border-[var(--color-border)] hover:border-[var(--color-border-strong)]'}">{genre}</button>
          {/each}
        </div>
      </div>

      <!-- Platforms -->
      <div class="space-y-3">
        <h3 class="font-sans font-bold text-[12px] uppercase tracking-widest text-[var(--color-text-tertiary)]">Platforms</h3>
        <div class="flex flex-wrap gap-1.5 max-h-[160px] overflow-y-auto pr-1 custom-scrollbar">
          <button onclick={() => selectedPlatform = 'All'} class="px-2.5 py-1 rounded-md font-sans text-[11px] font-semibold border transition-all cursor-pointer {selectedPlatform === 'All' ? 'bg-[var(--color-text-primary)] text-[var(--color-base-surface)] border-[var(--color-text-primary)]' : 'bg-transparent text-[var(--color-text-secondary)] border-[var(--color-border)] hover:border-[var(--color-border-strong)]'}">All</button>
          {#each allPlatforms.filter(p => p !== 'All') as platform}
            <button onclick={() => selectedPlatform = platform} class="px-2.5 py-1 rounded-md font-sans text-[11px] font-semibold border transition-all cursor-pointer {selectedPlatform === platform ? 'bg-[var(--color-text-primary)] text-[var(--color-base-surface)] border-[var(--color-text-primary)]' : 'bg-transparent text-[var(--color-text-secondary)] border-[var(--color-border)] hover:border-[var(--color-border-strong)]'}">{platform}</button>
          {/each}
        </div>
      </div>
    </aside>

    <!-- Main Content (Search & Grid) -->
    <main class="flex-1 min-w-0 flex flex-col gap-6 w-full">
      
      <!-- Top Search Bar -->
      <div class="relative w-full z-20">
        <input
          type="text"
          placeholder="Search for games…"
          bind:value={searchQuery}
          oninput={triggerSearch}
          aria-label="Search games"
          class="w-full rounded-2xl py-3.5 px-5 pl-12 font-sans text-[15px] font-medium bg-[var(--color-base-surface)] border border-[var(--color-border)] text-[var(--color-text-primary)] placeholder-[var(--color-text-tertiary)] shadow-sm focus:outline-none focus:ring-2 focus:ring-[#f38020]/30 transition-all"
        />
        <span class="material-symbols-outlined absolute left-4 top-[14px] text-[20px] text-[var(--color-text-tertiary)]">search</span>
      </div>

      <!-- Mobile Fallback Controls -->
      <div class="lg:hidden surface-card rounded-2xl p-4 border shadow-sm space-y-4">
        <div class="grid grid-cols-2 gap-3">
          <select bind:value={selectedGenre} class="bg-[var(--color-base-sunken)] border border-[var(--color-border)] rounded-xl py-2 px-3 font-sans text-[13px] font-semibold text-[var(--color-text-primary)]">
            <option value="All">All Genres</option>
            {#each allGenres.filter(g => g !== 'All') as genre}<option value={genre}>{genre}</option>{/each}
          </select>
          <select bind:value={selectedPlatform} class="bg-[var(--color-base-sunken)] border border-[var(--color-border)] rounded-xl py-2 px-3 font-sans text-[13px] font-semibold text-[var(--color-text-primary)]">
            <option value="All">All Platforms</option>
            {#each allPlatforms.filter(p => p !== 'All') as platform}<option value={platform}>{platform}</option>{/each}
          </select>
          <select bind:value={selectedSort} class="col-span-2 bg-[var(--color-base-sunken)] border border-[var(--color-border)] rounded-xl py-2 px-3 font-sans text-[13px] font-semibold text-[var(--color-text-primary)]">
            <option value="hottest">Sort: Hottest</option>
            <option value="relevance">Relevance</option>
            <option value="release-desc">Newest</option>
            <option value="release-asc">Oldest</option>
            <option value="rating-desc">Top Rated</option>
            <option value="title-asc">Title (A-Z)</option>
          </select>
        </div>
        {#if auth.user?.authenticated}
        <div class="flex items-center justify-between">
          <label class="flex items-center gap-2"><input type="checkbox" bind:checked={hideLogged} class="w-4 h-4 rounded-[4px]" /><span class="font-sans text-[13px] font-semibold">Hide Logged</span></label>
          <label class="flex items-center gap-2"><input type="checkbox" bind:checked={hideWishlist} class="w-4 h-4 rounded-[4px]" /><span class="font-sans text-[13px] font-semibold">Hide Wishlist</span></label>
        </div>
        {/if}
      </div>

<!-- Search & Browse results -->
    <div id="game-results" class="space-y-4 scroll-mt-24">
      <div class="flex items-center justify-between">
        <h2 class="font-mono text-[10px] uppercase tracking-wider text-[var(--color-text-secondary)]">
          {#if filteredGames.length > 0}
            Showing {pageStart + 1}–{Math.min(pageStart + PAGE_SIZE, filteredGames.length)} of {filteredGames.length} games
          {:else}
            Results (0)
          {/if}
        </h2>
      </div>

      {#if filteredGames.length > 0}
        <div class="p-1">
        <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-4 sm:gap-5">
          {#each paginatedGames as game (game.id)}
            <div class="relative flex flex-col h-full group/card surface-card border border-[var(--color-border)] shadow-sm rounded-[24px] p-3.5 transition-all hover:border-[var(--color-border-strong)] hover:shadow-md hover:-translate-y-1 hover:z-30">
              <GameCard
                id={game.id}
                slug={game.slug}
                title={game.title}
                coverUrl={game.coverUrl}
                releaseYear={game.releaseYear}
                rating={game.rating}
                metacritic={game.metacritic}
                status={getUserPrimaryStatus(game.id)}
                statusLabelOverride={getUserStatusLabel(game.id)}
                summary={game.summary}
                genres={game.genres}
                platforms={game.platforms}
              />
              <button
                onclick={() => openLoggingModal(game)}
                class="mt-3.5 w-full bg-[#f38020]/10 hover:bg-[#f38020] text-[#f38020] hover:text-white border border-[#f38020]/20 hover:border-transparent py-1.5 rounded-sm font-mono text-[10px] uppercase tracking-wider font-bold transition-all duration-200"
              >
                + Log Game
              </button>
            </div>
          {/each}
        </div>
        </div>
        {#if totalPages > 1}
          <nav aria-label="Games pagination" class="flex items-center justify-center gap-4 pt-4">
            <button
              type="button"
              aria-label="Previous page"
              disabled={visiblePage === 1}
              onclick={() => changePage(visiblePage - 1)}
              class="flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--color-border)] bg-[var(--color-base-surface)] text-[var(--color-text-primary)] transition-colors hover:bg-[var(--color-base-sunken)] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6" /></svg>
            </button>
            <span aria-live="polite" aria-atomic="true" class="text-sm font-medium text-[var(--color-text-secondary)]">Page {visiblePage} of {totalPages}</span>
            <button
              type="button"
              aria-label="Next page"
              disabled={visiblePage === totalPages}
              onclick={() => changePage(visiblePage + 1)}
              class="flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--color-border)] bg-[var(--color-base-surface)] text-[var(--color-text-primary)] transition-colors hover:bg-[var(--color-base-sunken)] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 6 6 6-6 6" /></svg>
            </button>
          </nav>
        {/if}
      {:else}
        <div class="surface-card border border-[var(--color-border)] rounded-3xl p-12 text-center flex flex-col items-center justify-center space-y-4">
          <div class="w-10 h-10 rounded-sm bg-[var(--color-base-sunken)] border-[var(--color-border)] flex items-center justify-center text-[var(--color-text-tertiary)]">
            <span class="material-symbols-outlined text-[20px] text-[var(--color-text-secondary)]">search_off</span>
          </div>
          <div class="space-y-1">
            <h3 class="font-sans font-bold text-[var(--color-text-primary)] text-md uppercase tracking-tight">No games discovered</h3>
            <p class="font-sans text-[13px] text-[var(--color-text-secondary)] max-w-sm">Refine your search term or select another category filter.</p>
          </div>
        </div>
      {/if}
    </div>
    </main>
  </div>
</div>

{#if LoggingModal}
  <LoggingModal
    isOpen={isModalOpen}
    game={activeLoggingGame}
    onClose={() => isModalOpen = false}
    onSave={saveGameLog}
  />
{/if}
