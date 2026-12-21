<script lang="ts">
  import { fade, scale } from 'svelte/transition';
  import RatingStars from '$lib/components/RatingStars.svelte';
  import GameCard from '$lib/components/GameCard.svelte';
  import { getGameHref } from '$lib/games';

  interface Props {
    userLogs: any[];
    resolvedGamesMetadata: any[];
    isLoadingStats: boolean;
    stats: any;
    isOwnProfile: boolean;
    isEditableLog: (log: any) => boolean;
    openEditLog: (log: any) => void;
    handleDeleteLog: (uri: string) => Promise<void>;
    pendingDeleteUri: string | null;
    revealedSpoilers: Set<string>;
    toggleSpoilerReveal: (id: string) => void;
  }

  let {
    userLogs,
    resolvedGamesMetadata,
    isLoadingStats,
    stats,
    isOwnProfile,
    isEditableLog,
    openEditLog,
    handleDeleteLog,
    pendingDeleteUri,
    revealedSpoilers,
    toggleSpoilerReveal
  }: Props = $props();

  let selectedCalendarMonth = $state(new Date().toISOString().slice(0, 7));
  let selectedCalendarDay = $state<string | null>(null);
  let hoveredDay = $state<any | null>(null);

  // Modal filter for top genres/platforms
  let selectedFilterType = $state<'genre' | 'platform' | null>(null);
  let selectedFilterValue = $state<string | null>(null);

  // Derive Heatmap
  const activityHeatmap = $derived.by(() => {
    const today = new Date();
    const startDate = new Date();
    startDate.setDate(today.getDate() - 364);
    
    const startDay = startDate.getDay();
    startDate.setDate(startDate.getDate() - startDay);

    const countsByDate: Record<string, number> = {};
    userLogs.forEach(log => {
      try {
        const d = new Date(log.createdAt);
        const yyyymmdd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        countsByDate[yyyymmdd] = (countsByDate[yyyymmdd] || 0) + 1;
      } catch {}
    });

    const days: { dateStr: string; count: number; level: number; isFuture: boolean }[] = [];
    const tempDate = new Date(startDate);
    
    const endOfWeekToday = new Date(today);
    endOfWeekToday.setDate(today.getDate() + (6 - today.getDay()));

    while (tempDate <= endOfWeekToday) {
      const yyyymmdd = `${tempDate.getFullYear()}-${String(tempDate.getMonth() + 1).padStart(2, '0')}-${String(tempDate.getDate()).padStart(2, '0')}`;
      const count = countsByDate[yyyymmdd] || 0;
      const isFuture = tempDate > today;
      
      let level = 0;
      if (!isFuture) {
        if (count === 1) level = 1;
        else if (count === 2) level = 2;
        else if (count >= 3) level = 3;
      }

      days.push({
        dateStr: tempDate.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }),
        count,
        level,
        isFuture
      });

      tempDate.setDate(tempDate.getDate() + 1);
    }

    return days;
  });

  const activityHeatmapWeeks = $derived(Math.ceil(activityHeatmap.length / 7));

  // Derive top genres and platforms
  const statsWrapped = $derived.by(() => {
    const genreCounts: Record<string, number> = {};
    const platformCounts: Record<string, number> = {};

    userLogs.forEach(log => {
      const match = resolvedGamesMetadata.find(g => String(g.id) === String(log.game.id));
      if (match) {
        (match.genres || []).forEach((g: string) => {
          genreCounts[g] = (genreCounts[g] || 0) + 1;
        });
      }
      if (log.platform) {
        platformCounts[log.platform] = (platformCounts[log.platform] || 0) + 1;
      } else if (match && match.platforms && match.platforms.length > 0) {
        const p = match.platforms[0];
        platformCounts[p] = (platformCounts[p] || 0) + 1;
      }
    });

    const sortedGenres = Object.entries(genreCounts)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);

    const sortedPlatforms = Object.entries(platformCounts)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);

    const maxGenre = Math.max(...sortedGenres.map(g => g.count), 1);
    const maxPlatform = Math.max(...sortedPlatforms.map(p => p.count), 1);

    return {
      genres: sortedGenres.map(g => ({ ...g, percent: (g.count / maxGenre) * 100 })),
      platforms: sortedPlatforms.map(p => ({ ...p, percent: (p.count / maxPlatform) * 100 }))
    };
  });

  // Derive Rating Distribution
  const ratingDistribution = $derived.by(() => {
    const dist = Array(10).fill(0);
    userLogs.forEach(l => {
      const r = typeof l.rating === 'string' ? parseFloat(l.rating) : l.rating;
      if (r && r >= 1 && r <= 10) {
        dist[Math.round(r) - 1]++;
      }
    });
    const maxVal = Math.max(...dist, 1);
    return dist.map((count, index) => {
      const val = (index + 1) / 2;
      return {
        ratingVal: val % 1 === 0 ? String(val) : val.toFixed(1),
        count,
        percent: (count / maxVal) * 100
      };
    });
  });

  // Derive Calendar Data
  const calendarMonthData = $derived.by(() => {
    const [year, month] = selectedCalendarMonth.split('-').map(Number);
    if (!year || !month) return { label: '', days: [] as any[] };

    const firstDay = new Date(year, month - 1, 1);
    const lastDay = new Date(year, month, 0);
    const start = new Date(firstDay);
    start.setDate(start.getDate() - start.getDay());
    const end = new Date(lastDay);
    end.setDate(end.getDate() + (6 - end.getDay()));

    const countsByDate = new Map<string, any[]>();
    for (const log of userLogs) {
      const d = new Date(log.createdAt);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const current = countsByDate.get(key) || [];
      current.push(log);
      countsByDate.set(key, current);
    }

    const days = [];
    const cursor = new Date(start);
    while (cursor <= end) {
      const key = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}-${String(cursor.getDate()).padStart(2, '0')}`;
      const logs = countsByDate.get(key) || [];
      days.push({
        key,
        dayNumber: cursor.getDate(),
        inMonth: cursor.getMonth() === month - 1,
        count: logs.length,
        logs
      });
      cursor.setDate(cursor.getDate() + 1);
    }

    return {
      label: firstDay.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }),
      days
    };
  });

  const selectedCalendarLogs = $derived.by(() => {
    if (!selectedCalendarDay) return [];
    return calendarMonthData.days.find((day) => day.key === selectedCalendarDay)?.logs || [];
  });

  const filteredGamesForModal = $derived.by(() => {
    if (!selectedFilterType || !selectedFilterValue) return [];
    
    return userLogs.filter(log => {
      const match = resolvedGamesMetadata.find(g => String(g.id) === String(log.game.id));
      if (selectedFilterType === 'genre') {
        return match && (match.genres || []).includes(selectedFilterValue!);
      } else {
        if (log.platform) {
          return log.platform === selectedFilterValue;
        } else if (match && match.platforms && match.platforms.length > 0) {
          return match.platforms[0] === selectedFilterValue;
        }
        return false;
      }
    }).map(log => {
      const match = resolvedGamesMetadata.find(g => String(g.id) === String(log.game.id));
      return {
        id: log.game.id,
        slug: match?.slug,
        title: log.game.title,
        coverUrl: log.game.coverUrl,
        rating: log.rating,
        releaseYear: match?.releaseYear,
        summary: match?.summary,
        genres: match?.genres,
        platforms: match?.platforms
      };
    });
  });
</script>

<div class="space-y-10">
  <!-- Bento Grid -->
  <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
    <!-- Activity Heatmap (Bento Full Width) -->
    <div class="surface-card rounded-3xl p-6 lg:col-span-3 space-y-5 text-left transition-transform hover:-translate-y-1 border border-[var(--color-border)] shadow-sm">
      <div class="flex items-center justify-between">
        <h3 class="font-sans font-bold text-[14px] text-[var(--color-text-primary)] tracking-tight uppercase flex items-center gap-2">
          <span class="material-symbols-outlined text-[var(--color-accent)] text-[18px]">calendar_month</span>
          Logging Activity
        </h3>
        {#if hoveredDay}
          <span class="font-mono text-[11px] text-[var(--color-accent)] font-bold transition-all duration-150">
            {hoveredDay.count} {hoveredDay.count === 1 ? 'log' : 'logs'} on {hoveredDay.dateStr}
          </span>
        {:else}
          <span class="font-mono text-[11px] text-[var(--color-text-tertiary)] transition-all duration-150">{activityHeatmap.filter(d => d.count > 0 && !d.isFuture).length} active days in the last 365 days</span>
        {/if}
      </div>
      
      <div class="flex gap-3 items-stretch">
        <!-- Day labels column -->
        <div class="grid grid-rows-7 gap-[4px] text-[10px] font-mono text-[var(--color-text-tertiary)] select-none pr-2 pt-6">
          <span class="row-start-1 flex items-center">Sun</span>
          <span class="row-start-2 flex items-center">Mon</span>
          <span class="row-start-3 flex items-center">Tue</span>
          <span class="row-start-4 flex items-center">Wed</span>
          <span class="row-start-5 flex items-center font-medium">Thu</span>
          <span class="row-start-6 flex items-center font-medium">Fri</span>
          <span class="row-start-7 flex items-center font-medium">Sat</span>
        </div>
        <!-- Scrollable Heatmap -->
        <div class="min-w-0 flex-grow py-1 overflow-x-auto scrollbar-none sm:scrollbar-thin w-full">
          <div class="flex text-[10px] font-mono text-[var(--color-text-tertiary)] mb-2 w-full justify-between px-1">
            <span>Months ago</span>
            <span>Recent</span>
          </div>
          <div
            class="grid grid-flow-col grid-rows-7 gap-[4px] w-full"
            style={`grid-template-columns: repeat(${activityHeatmapWeeks}, minmax(12px, 1fr));`}
          >
            {#each activityHeatmap as day}
              {#if day.isFuture}
                <div class="w-full aspect-square bg-transparent"></div>
              {:else}
                <div 
                  role="img"
                  aria-label={`${day.count} ${day.count === 1 ? 'log' : 'logs'} on ${day.dateStr}`}
                  onmouseenter={() => hoveredDay = day}
                  onmouseleave={() => hoveredDay = null}
                  class="w-full aspect-square rounded-sm transition-all duration-300 relative cursor-pointer
                    {day.level === 0 ? 'bg-[var(--color-base-sunken)] border border-[var(--color-border)] hover:border-[var(--color-text-tertiary)] hover:bg-[var(--color-base-raised)]' : ''}
                    {day.level === 1 ? 'bg-[var(--color-accent)]/30 border border-transparent hover:bg-[var(--color-accent)]/40 hover:scale-110 z-10' : ''}
                    {day.level === 2 ? 'bg-[var(--color-accent)]/60 border border-transparent hover:bg-[var(--color-accent)]/70 hover:scale-110 z-10 shadow-sm' : ''}
                    {day.level === 3 ? 'bg-[var(--color-accent)] border border-[var(--color-accent)] hover:scale-125 z-20 shadow-md' : ''}"
                >
                </div>
              {/if}
            {/each}
          </div>
        </div>
      </div>
      
      <!-- Legend -->
      <div class="flex items-center justify-end gap-2 text-[10px] font-mono text-[var(--color-text-tertiary)] pt-2">
        <span>Less</span>
        <div class="flex gap-[4px]">
          <div class="w-3 h-3 rounded-sm bg-[var(--color-base-sunken)] border border-[var(--color-border)]"></div>
          <div class="w-3 h-3 rounded-sm bg-[var(--color-accent)]/30"></div>
          <div class="w-3 h-3 rounded-sm bg-[var(--color-accent)]/60"></div>
          <div class="w-3 h-3 rounded-sm bg-[var(--color-accent)]"></div>
        </div>
        <span>More</span>
      </div>
    </div>

    <!-- Genre Distribution Card -->
    <div class="surface-card rounded-3xl p-6 border border-[var(--color-border)] shadow-sm space-y-6 flex flex-col justify-between min-h-[360px]">
      <div class="space-y-6">
        <h3 class="font-sans font-bold text-[15px] text-[var(--color-text-primary)] tracking-tight uppercase flex items-center gap-2">
          <span class="material-symbols-outlined text-[var(--color-accent)] text-[20px]">category</span>
          Top Genres
        </h3>

        {#if isLoadingStats}
          <div class="space-y-4 animate-pulse py-4">
            {#each Array(4) as _}
              <div class="h-6 bg-[var(--color-base-sunken)] rounded-full w-full"></div>
            {/each}
          </div>
        {:else if statsWrapped.genres.length > 0}
          <div class="space-y-5">
            {#each statsWrapped.genres.slice(0, 5) as genre}
              <button 
                type="button"
                onclick={() => {
                  selectedFilterType = 'genre';
                  selectedFilterValue = genre.name;
                }}
                class="w-full text-left space-y-2 cursor-pointer group border-0 bg-transparent outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:ring-offset-2 rounded-lg"
              >
                <div class="flex justify-between font-sans text-[12px] items-end">
                  <span class="text-[var(--color-text-primary)] font-medium group-hover:text-[var(--color-accent)] transition-colors">{genre.name}</span>
                  <span class="text-[var(--color-text-secondary)] font-mono text-[10px]">{genre.count} logged</span>
                </div>
                <div class="w-full bg-[var(--color-base-sunken)] h-1.5 rounded-full overflow-hidden">
                  <div 
                    class="bg-[var(--color-accent)] h-full rounded-full transition-all duration-500 opacity-80 group-hover:opacity-100"
                    style="width: {genre.percent}%"
                  ></div>
                </div>
              </button>
            {/each}
          </div>
        {:else}
          <div class="flex flex-col items-center justify-center py-10 text-center gap-3 bg-[var(--color-base-raised)] rounded-2xl h-full border border-[var(--color-border)] border-dashed">
            <span class="material-symbols-outlined text-[32px] text-[var(--color-text-tertiary)]">interests</span>
            <div class="text-[var(--color-text-secondary)] font-sans text-[13px] max-w-[200px] leading-relaxed">
              No genre metrics available. Keep logging games!
            </div>
          </div>
        {/if}
      </div>
    </div>

    <!-- Platform Distribution Card -->
    <div class="surface-card rounded-3xl p-6 border border-[var(--color-border)] shadow-sm space-y-6 flex flex-col justify-between min-h-[360px]">
      <div class="space-y-6">
        <h3 class="font-sans font-bold text-[15px] text-[var(--color-text-primary)] tracking-tight uppercase flex items-center gap-2">
          <span class="material-symbols-outlined text-[var(--color-accent)] text-[20px]">sports_esports</span>
          Top Platforms
        </h3>

        {#if isLoadingStats}
          <div class="space-y-4 animate-pulse py-4">
            {#each Array(4) as _}
              <div class="h-6 bg-[var(--color-base-sunken)] rounded-full w-full"></div>
            {/each}
          </div>
        {:else if statsWrapped.platforms.length > 0}
          <div class="space-y-5">
            {#each statsWrapped.platforms.slice(0, 5) as platform}
              <button 
                type="button"
                onclick={() => {
                  selectedFilterType = 'platform';
                  selectedFilterValue = platform.name;
                }}
                class="w-full text-left space-y-2 cursor-pointer group border-0 bg-transparent outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:ring-offset-2 rounded-lg"
              >
                <div class="flex justify-between font-sans text-[12px] items-end">
                  <span class="text-[var(--color-text-primary)] font-medium group-hover:text-[var(--color-accent)] transition-colors">{platform.name}</span>
                  <span class="text-[var(--color-text-secondary)] font-mono text-[10px]">{platform.count} logged</span>
                </div>
                <div class="w-full bg-[var(--color-base-sunken)] h-1.5 rounded-full overflow-hidden">
                  <div 
                    class="bg-[var(--color-accent)] h-full rounded-full transition-all duration-500 opacity-80 group-hover:opacity-100"
                    style="width: {platform.percent}%"
                  ></div>
                </div>
              </button>
            {/each}
          </div>
        {:else}
          <div class="flex flex-col items-center justify-center py-10 text-center gap-3 bg-[var(--color-base-raised)] rounded-2xl h-full border border-[var(--color-border)] border-dashed">
            <span class="material-symbols-outlined text-[32px] text-[var(--color-text-tertiary)]">videogame_asset</span>
            <div class="text-[var(--color-text-secondary)] font-sans text-[13px] max-w-[200px] leading-relaxed">
              No platform metrics available. Keep logging games!
            </div>
          </div>
        {/if}
      </div>
    </div>

    <!-- Rating Distribution Card -->
    <div class="surface-card rounded-3xl p-6 border border-[var(--color-border)] shadow-sm space-y-6 flex flex-col justify-between min-h-[360px]">
      <div class="space-y-6 flex flex-col h-full justify-between">
        <div class="flex items-center justify-between gap-1.5">
          <h3 class="font-sans font-bold text-[15px] text-[var(--color-text-primary)] tracking-tight uppercase flex items-center gap-1.5 shrink-0">
            <span class="material-symbols-outlined text-[var(--color-accent)] text-[20px]">grade</span>
            Rating Dist.
          </h3>
          <div class="text-[var(--color-text-secondary)] font-mono text-[11px] shrink-0 bg-[var(--color-base-raised)] px-2 py-1 rounded-full">
            Avg: <span class="text-[var(--color-accent)] font-bold">⭐ {stats.avgRating}</span>
          </div>
        </div>

        <div class="flex flex-grow h-[220px] items-end justify-between gap-2 rounded-2xl p-4 bg-[var(--color-base-raised)] border border-[var(--color-border)] relative">
          <!-- Subtle gridlines -->
          <div class="absolute inset-0 flex flex-col justify-between py-5 pointer-events-none px-4">
            {#each Array(4) as _}
              <div class="w-full border-t border-[var(--color-border)] opacity-60"></div>
            {/each}
          </div>

          {#each ratingDistribution as item}
            <div class="flex flex-col items-center justify-end h-full group w-full z-10">
              <div class="w-full flex-grow flex items-end relative mb-3 justify-center">
                <div 
                  class="relative rounded-t-sm transition-all duration-300 bg-[var(--color-accent)]/80 group-hover:bg-[var(--color-accent)] cursor-pointer w-[6px] sm:w-[12px]"
                  style="height: {Math.max(item.percent, 3)}%"
                >
                  {#if item.count > 0}
                    <span class="absolute inset-x-0 -top-7 hidden select-none text-center font-mono text-[10px] font-bold text-[var(--color-text-primary)] group-hover:block bg-[var(--color-base-surface)] border border-[var(--color-border)] shadow-sm rounded-md px-1 py-0.5 -mx-3 z-20">{item.count}</span>
                  {/if}
                </div>
              </div>
              <span class="font-mono text-[9px] font-semibold text-[var(--color-text-secondary)] group-hover:text-[var(--color-text-primary)]">{item.ratingVal}</span>
            </div>
          {/each}
        </div>
      </div>
    </div>
  </div>

  <!-- Calendar View (Full Width below stats) -->
  <div class="surface-card border border-[var(--color-border)] shadow-sm rounded-3xl p-6 lg:p-8 space-y-8 text-left">
    <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
      <div>
        <h3 class="font-sans font-bold text-[18px] text-[var(--color-text-primary)] tracking-tight uppercase flex items-center gap-2">
          <span class="material-symbols-outlined text-[var(--color-accent)] text-[22px]">event_note</span>
          Calendar View
        </h3>
        <p class="font-sans text-[14px] text-[var(--color-text-secondary)] mt-1">{calendarMonthData.label}</p>
      </div>
      <input
        type="month"
        bind:value={selectedCalendarMonth}
        aria-label="Select calendar month"
        class="bg-[var(--color-base-raised)] border border-[var(--color-border)] hover:border-[var(--color-text-tertiary)] transition-colors rounded-xl py-2.5 px-4 font-mono text-[12px] text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]"
      />
    </div>

    <div class="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_340px] gap-8">
      <div class="bg-[var(--color-base-raised)] border border-[var(--color-border)] rounded-2xl p-5">
        <div class="grid grid-cols-7 gap-2 mb-4">
          {#each ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as day}
            <div class="font-mono text-[11px] uppercase tracking-wider font-semibold text-[var(--color-text-secondary)] text-center">{day}</div>
          {/each}
        </div>

        <div class="grid grid-cols-7 gap-2">
          {#each calendarMonthData.days as day}
            <button
              type="button"
              onclick={() => selectedCalendarDay = day.key}
              class="min-h-[80px] rounded-lg border p-2.5 text-left transition-all cursor-pointer relative group
              {day.inMonth ? 'bg-[var(--color-base-surface)] border-[var(--color-border)] hover:border-[var(--color-text-tertiary)] hover:shadow-sm' : 'bg-transparent border-transparent opacity-50'}
              {selectedCalendarDay === day.key ? '!border-[var(--color-accent)] !ring-1 !ring-[var(--color-accent)] shadow-md bg-[var(--color-base-surface)]' : ''}"
            >
              <div class="flex items-start justify-between gap-1">
                <span class="font-sans text-[13px] font-medium {day.inMonth ? 'text-[var(--color-text-primary)]' : 'text-[var(--color-text-tertiary)]'} {selectedCalendarDay === day.key ? 'text-[var(--color-accent)]' : ''}">{day.dayNumber}</span>
                {#if day.count > 0}
                  <span class="font-mono text-[9px] font-bold text-[var(--color-base-surface)] bg-[var(--color-accent)] px-1.5 py-0.5 rounded-full">{day.count}</span>
                {/if}
              </div>
              {#if day.count > 0}
                <div class="mt-4 flex flex-wrap gap-1">
                  {#each day.logs.slice(0, 5) as log}
                    <div class="w-1.5 h-1.5 rounded-full
                      {log.status === 'completed' ? 'bg-[var(--color-accent)]' : ''}
                      {log.status === 'playing' ? 'bg-orange-400' : ''}
                      {log.status === 'backlog' ? 'bg-amber-400' : ''}
                      {log.status === 'dropped' ? 'bg-rose-400' : ''}
                      {log.status !== 'completed' && log.status !== 'playing' && log.status !== 'backlog' && log.status !== 'dropped' ? 'bg-zinc-400' : ''}">
                    </div>
                  {/each}
                  {#if day.logs.length > 5}
                    <div class="w-1.5 h-1.5 rounded-full bg-[var(--color-border)]"></div>
                  {/if}
                </div>
              {/if}
            </button>
          {/each}
        </div>
      </div>

      <div class="bg-[var(--color-base-surface)] border border-[var(--color-border)] shadow-sm rounded-2xl p-6 flex flex-col h-full max-h-[600px]">
        <div class="pb-4 border-b border-[var(--color-border)] mb-4 shrink-0">
          <h4 class="font-sans text-[16px] font-bold text-[var(--color-text-primary)] tracking-tight uppercase">Selected Day</h4>
          <p class="font-sans text-[13px] text-[var(--color-text-secondary)] mt-1">
            {selectedCalendarDay
              ? new Date(`${selectedCalendarDay}T12:00:00`).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' })
              : 'Choose a day to inspect its logs.'}
          </p>
        </div>

        {#if selectedCalendarDay && selectedCalendarLogs.length > 0}
          <div class="space-y-4 overflow-y-auto pr-2 flex-grow scrollbar-thin">
            {#each selectedCalendarLogs as log (log.id)}
              <div class="bg-[var(--color-base-raised)] border border-[var(--color-border)] rounded-2xl p-4 space-y-3 transition-colors hover:border-[var(--color-text-tertiary)]">
                <div class="flex items-center justify-between gap-3">
                  <div class="flex flex-col gap-1 min-w-0">
                    <a href={getGameHref({ id: log.game.id, slug: resolvedGamesMetadata.find(g => String(g.id) === String(log.game.id))?.slug })} class="font-sans text-[14px] font-bold text-[var(--color-text-primary)] hover:text-[var(--color-accent)] transition-colors truncate">
                      {log.game.title}
                    </a>
                    <span class="font-mono text-[9px] uppercase tracking-wider font-semibold text-[var(--color-text-secondary)] shrink-0">{log.status}</span>
                  </div>
                  {#if isOwnProfile}
                    <div class="flex flex-col items-end gap-1 shrink-0">
                      {#if isEditableLog(log)}
                        <button
                          onclick={() => openEditLog(log)}
                          class="font-mono text-[9px] uppercase tracking-wider font-semibold text-[var(--color-text-secondary)] hover:text-[var(--color-accent)] cursor-pointer"
                        >
                          Edit
                        </button>
                      {/if}
                      <button
                        onclick={() => handleDeleteLog(log.id)}
                        class="font-mono text-[9px] uppercase tracking-wider font-semibold cursor-pointer {pendingDeleteUri === log.id ? 'text-rose-500' : 'text-[var(--color-text-tertiary)] hover:text-rose-500'}"
                      >
                        {pendingDeleteUri === log.id ? 'Confirm' : 'Delete'}
                      </button>
                    </div>
                  {/if}
                </div>
                {#if log.rating || log.hoursPlayed || log.platform || log.recommended !== undefined || log.difficulty || log.replayCount || log.wouldReplay !== undefined}
                  <div class="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--color-border)]">
                    {#if log.rating}
                      <div class="flex items-center text-[var(--color-accent)] mr-1 shrink-0 bg-[var(--color-base-surface)] px-1.5 py-0.5 rounded-md border border-[var(--color-border)]">
                        <RatingStars rating={log.rating} size="sm" />
                      </div>
                    {/if}
                    {#if log.hoursPlayed}
                      <span class="font-mono text-[10px] text-[var(--color-text-secondary)] border border-[var(--color-border)] px-2 py-1 rounded-full bg-[var(--color-base-surface)] flex items-center gap-1 shrink-0 whitespace-nowrap">
                        <span class="material-symbols-outlined text-[12px]">schedule</span> {log.hoursPlayed}h
                      </span>
                    {/if}
                    {#if log.platform}
                      <span class="font-mono text-[10px] text-[var(--color-text-secondary)] border border-[var(--color-border)] px-2 py-1 rounded-full bg-[var(--color-base-surface)] shrink-0 whitespace-nowrap">
                        {log.platform}
                      </span>
                    {/if}
                    {#if log.recommended !== undefined && log.recommended !== null}
                      <span class="font-mono text-[10px] text-[var(--color-text-secondary)] border border-[var(--color-border)] px-2 py-1 rounded-full bg-[var(--color-base-surface)] flex items-center gap-1 shrink-0 whitespace-nowrap">
                        <span class="material-symbols-outlined text-[12px] {log.recommended ? 'text-[var(--color-accent)]' : 'text-rose-500'}">
                          {log.recommended ? 'thumb_up' : 'thumb_down'}
                        </span>
                        {log.recommended ? 'Rec' : 'No Rec'}
                      </span>
                    {/if}
                    {#if log.difficulty}
                      <span class="font-mono text-[10px] text-[var(--color-text-secondary)] border border-[var(--color-border)] px-2 py-1 rounded-full bg-[var(--color-base-surface)] flex items-center gap-1 shrink-0 whitespace-nowrap">
                        <span class="material-symbols-outlined text-[12px] text-amber-500">speed</span>
                        {log.difficulty}
                      </span>
                    {/if}
                    {#if log.replayCount && log.replayCount > 0}
                      <span class="font-mono text-[10px] text-[var(--color-text-secondary)] border border-[var(--color-border)] px-2 py-1 rounded-full bg-[var(--color-base-surface)] flex items-center gap-1 shrink-0 whitespace-nowrap">
                        <span class="material-symbols-outlined text-[12px] text-emerald-500">replay</span>
                        {log.replayCount}x
                      </span>
                    {/if}
                    {#if log.wouldReplay !== undefined && log.wouldReplay !== null}
                      <span class="font-mono text-[10px] text-[var(--color-text-secondary)] border border-[var(--color-border)] px-2 py-1 rounded-full bg-[var(--color-base-surface)] flex items-center gap-1 shrink-0 whitespace-nowrap">
                        <span class="material-symbols-outlined text-[12px] text-fuchsia-500">repeat</span>
                        {log.wouldReplay ? 'Replay' : 'No Replay'}
                      </span>
                    {/if}
                  </div>
                {/if}
                {#if log.review}
                  {#if log.spoiler}
                    <div class="mt-2 pt-2 border-t border-[var(--color-border)]">
                      {#if revealedSpoilers.has(log.id)}
                        <p class="font-sans text-[13px] text-[var(--color-text-primary)] leading-relaxed italic">
                          "{log.review}"
                        </p>
                        <button
                          onclick={() => toggleSpoilerReveal(log.id)}
                          class="font-mono text-[9px] uppercase tracking-wider font-semibold text-amber-600 hover:text-[var(--color-accent)] mt-2 cursor-pointer bg-amber-50 px-2 py-1 rounded-md"
                        >
                          Hide Spoiler
                        </button>
                      {:else}
                        <div class="bg-[var(--color-base-surface)] border border-[var(--color-border)] rounded-xl p-3 flex flex-col items-start gap-2">
                          <span class="font-mono text-[10px] text-amber-600 font-bold uppercase tracking-widest flex items-center gap-1">
                            <span class="material-symbols-outlined text-[14px]">warning</span>
                            Spoilers
                          </span>
                          <button
                            onclick={() => toggleSpoilerReveal(log.id)}
                            class="bg-[var(--color-base-raised)] hover:bg-[var(--color-base-sunken)] border border-[var(--color-border)] text-[var(--color-text-primary)] px-3 py-1 font-mono text-[10px] uppercase font-bold tracking-wider rounded-lg transition-colors cursor-pointer"
                          >
                            Show Review
                          </button>
                        </div>
                      {/if}
                    </div>
                  {:else}
                    <p class="font-sans text-[13px] text-[var(--color-text-secondary)] leading-relaxed italic mt-2 pt-2 border-t border-[var(--color-border)]">"{log.review}"</p>
                  {/if}
                {/if}
              </div>
            {/each}
          </div>
        {:else if selectedCalendarDay}
          <div class="flex-grow flex flex-col items-center justify-center text-center gap-3 bg-[var(--color-base-raised)] rounded-2xl border border-[var(--color-border)] border-dashed p-6">
            <span class="material-symbols-outlined text-[32px] text-[var(--color-text-tertiary)]">event_busy</span>
            <div class="text-[var(--color-text-secondary)] font-sans text-[13px] max-w-[200px]">
              No logs on this day.
            </div>
          </div>
        {:else}
          <div class="flex-grow flex flex-col items-center justify-center text-center gap-3 bg-[var(--color-base-raised)] rounded-2xl border border-[var(--color-border)] border-dashed p-6">
            <span class="material-symbols-outlined text-[32px] text-[var(--color-text-tertiary)]">ads_click</span>
            <div class="text-[var(--color-text-secondary)] font-sans text-[13px] max-w-[200px]">
              Pick a day from the calendar to review the timeline for that date.
            </div>
          </div>
        {/if}
      </div>
    </div>
  </div>
</div>

{#if selectedFilterType && selectedFilterValue}
  <div
    class="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-[var(--color-accent)]/20 backdrop-blur-sm"
    transition:fade={{ duration: 150 }}
    onclick={() => { selectedFilterType = null; selectedFilterValue = null; }}
    onkeydown={(e) => { if (e.key === 'Escape') { selectedFilterType = null; selectedFilterValue = null; } }}
    role="button"
    tabindex="-1"
    aria-label="Close modal"
  >
    <div
      class="relative w-full max-w-5xl rounded-3xl border border-[var(--color-border)] surface-card shadow-2xl flex flex-col max-h-[calc(100svh-2rem)] sm:max-h-[85vh] overflow-hidden"
      transition:scale={{ start: 0.96, duration: 200, opacity: 0 }}
      onclick={(e) => e.stopPropagation()}
      onkeydown={(e) => e.stopPropagation()}
      role="dialog"
      aria-modal="true"
      tabindex="-1"
    >
      <!-- Header -->
      <div class="flex items-center justify-between p-6 border-b border-[var(--color-border)] bg-[var(--color-base-surface)] z-10">
        <div>
          <h2 class="font-sans text-[20px] font-bold text-[var(--color-text-primary)] tracking-tight uppercase flex items-center gap-2">
            <span class="material-symbols-outlined text-[var(--color-accent)]">
              {selectedFilterType === 'genre' ? 'category' : 'sports_esports'}
            </span>
            Games in {selectedFilterType === 'genre' ? 'Genre' : 'Platform'}
          </h2>
          <p class="font-mono text-[12px] font-medium text-[var(--color-text-secondary)] mt-1.5 flex items-center gap-2">
            <span class="bg-[var(--color-base-raised)] px-2 py-0.5 rounded-md border border-[var(--color-border)] text-[var(--color-text-primary)]">{selectedFilterValue}</span> 
            <span>{filteredGamesForModal.length} {filteredGamesForModal.length === 1 ? 'game' : 'games'} logged</span>
          </p>
        </div>
        <button
          onclick={() => { selectedFilterType = null; selectedFilterValue = null; }}
          class="p-2 bg-[var(--color-base-raised)] border border-[var(--color-border)] hover:bg-[var(--color-base-sunken)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] rounded-full transition-colors flex-shrink-0 cursor-pointer shadow-sm"
          aria-label="Close filter modal"
        >
          <span class="material-symbols-outlined text-[20px] block">close</span>
        </button>
      </div>

      <!-- Body -->
      <div class="p-5 sm:p-8 overflow-y-auto bg-[var(--color-base-bg)]">
        <div class="grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] sm:grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-5">
          {#each filteredGamesForModal as game (game.id)}
            <div class="surface-card border border-[var(--color-border)] shadow-sm rounded-2xl p-3 hover:shadow-md transition-all text-left hover:-translate-y-1">
              <GameCard
                id={game.id}
                slug={game.slug}
                title={game.title}
                coverUrl={game.coverUrl}
                rating={game.rating}
                releaseYear={game.releaseYear}
                summary={game.summary}
                genres={game.genres}
                platforms={game.platforms}
              />
            </div>
          {/each}
        </div>
      </div>
    </div>
  </div>
{/if}
