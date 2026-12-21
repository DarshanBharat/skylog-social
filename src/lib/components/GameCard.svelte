<script lang="ts">
  import PlatformBadge from '$lib/components/PlatformBadge.svelte';
  import { getGameHref } from '$lib/games';

  interface Props {
    id: string;
    slug?: string;
    title: string;
    coverUrl?: string;
    rating?: number; // 0 to 100 scale
    metacritic?: number; // Metacritic / critic aggregate score (0 to 100)
    releaseYear?: number;
    metaLabel?: string;
    status?: 'playing' | 'completed' | 'dropped' | 'backlog' | 'wishlist';
    statusLabelOverride?: string;
    summary?: string;
    genres?: string[];
    platforms?: string[];
  }

  let { 
    id, 
    slug,
    title, 
    coverUrl = '', 
    rating = 0, 
    metacritic,
    releaseYear, 
    metaLabel,
    status,
    statusLabelOverride,
    summary,
    genres,
    platforms
  }: Props = $props();

  const statusStyle: Record<string, string> = {
    playing:   'background: rgba(217,119,6,0.10); color: #92400e; border: 1px solid rgba(217,119,6,0.22);',
    completed: 'background: rgba(5,150,105,0.10); color: #065f46; border: 1px solid rgba(5,150,105,0.22);',
    dropped:   'background: rgba(220,38,38,0.10); color: #991b1b; border: 1px solid rgba(220,38,38,0.22);',
    backlog:   'background: rgba(37,99,235,0.10); color: #1e3a8a; border: 1px solid rgba(37,99,235,0.22);',
    wishlist:  'background: rgba(124,58,237,0.10); color: #4c1d95; border: 1px solid rgba(124,58,237,0.22);'
  };

  const statusLabels: Record<string, string> = {
    playing: 'Playing',
    completed: 'Completed',
    dropped: 'Dropped',
    backlog: 'Backlog',
    wishlist: 'Wishlist'
  };

  // Metacritic score: prioritize metacritic prop, then rating out of 100
  const metaScore = $derived(
    typeof metacritic === 'number' && metacritic > 0
      ? Math.round(metacritic)
      : (typeof rating === 'number' && rating > 0 ? Math.round(rating) : null)
  );

  const metaBadgeStyle = $derived.by(() => {
    if (!metaScore) return { bg: 'transparent', text: 'transparent', border: 'transparent' };
    if (metaScore >= 75) {
      return {
        bg: 'rgba(16, 185, 129, 0.95)',
        text: '#ffffff',
        border: 'rgba(5, 150, 105, 0.4)'
      };
    } else if (metaScore >= 50) {
      return {
        bg: 'rgba(245, 158, 11, 0.95)',
        text: '#ffffff',
        border: 'rgba(217, 119, 6, 0.4)'
      };
    } else {
      return {
        bg: 'rgba(239, 68, 68, 0.95)',
        text: '#ffffff',
        border: 'rgba(220, 38, 38, 0.4)'
      };
    }
  });
</script>

<a
  href={getGameHref({ id, slug })}
  class="group flex flex-col w-full cursor-pointer relative press-feedback hover:z-30"
>
  <!-- Ambient Glow Background (Apple Music style) -->
  {#if coverUrl && coverUrl.startsWith('http')}
    <div class="absolute inset-0 z-0 overflow-visible opacity-0 group-hover:opacity-100 transition-opacity duration-700 ease-out pointer-events-none">
      <img
        src={coverUrl}
        alt=""
        class="w-full h-full object-cover rounded-xl blur-2xl scale-[0.85] translate-y-4 opacity-50 saturate-[1.5]"
      />
    </div>
  {/if}

  <!-- Poster -->
  <div
    class="relative overflow-hidden rounded-xl poster-aspect z-10 bg-white"
    style="border: 1px solid var(--color-border); box-shadow: var(--shadow-sm); transition: transform var(--transition-base), box-shadow var(--transition-base);"
  >
    {#if coverUrl && coverUrl.startsWith('http')}
      <img
        src={coverUrl}
        alt={title}
        loading="lazy"
        class="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
      />
    {:else}
      <div class="w-full h-full flex flex-col items-center justify-center p-3 text-center" style="background: var(--color-base-raised);">
        <span class="material-symbols-outlined text-[26px] mb-1" style="color: var(--color-text-tertiary);">sports_esports</span>
        <span class="text-[11px] font-medium line-clamp-2" style="color: var(--color-text-tertiary); font-family: var(--font-sans);">{title}</span>
      </div>
    {/if}

    <!-- Top overlay: status badge + rating -->
    <div class="absolute inset-x-0 top-0 flex items-start justify-between p-2 pointer-events-none z-10 gap-1.5">
      {#if status}
        <span class="inline-flex text-[10px] font-semibold px-2 py-0.5 rounded-full backdrop-blur-sm" style="{statusStyle[status] || 'background: rgba(0,0,0,0.5); color: #fff; border: 1px solid rgba(255,255,255,0.15);'}">
          {statusLabelOverride || statusLabels[status] || status}
        </span>
      {:else}
        <div></div>
      {/if}

      {#if metaScore}
        <div
          class="flex items-center justify-center rounded-md px-1.5 py-0.5 backdrop-blur-md shadow-sm select-none"
          style="background: {metaBadgeStyle.bg}; color: {metaBadgeStyle.text}; border: 1px solid {metaBadgeStyle.border}; box-shadow: var(--shadow-xs);"
          title="Metacritic Score: {metaScore}"
        >
          <span class="text-[11px] font-black font-mono leading-none">{metaScore}</span>
        </div>
      {/if}
    </div>

    <!-- Bottom hover gradient -->
    <div class="absolute inset-x-0 bottom-0 h-14 opacity-0 transition-opacity duration-200 group-hover:opacity-100 pointer-events-none"
      style="background: linear-gradient(to top, rgba(0,0,0,0.35), transparent);">
    </div>
  </div>

  <!-- Game info below card -->
  <div class="mt-2 space-y-0.5 px-0.5">
    <h3 class="text-[13px] font-semibold leading-snug line-clamp-1 transition-colors" style="color: var(--color-text-primary); font-family: var(--font-sans);">
      {title}
    </h3>
    <div class="flex items-center justify-between text-[12px]" style="color: var(--color-text-tertiary);">
      <span>{metaLabel || releaseYear || 'TBA'}</span>
      {#if platforms && platforms.length > 0}
        <span class="truncate max-w-[55%] text-right text-[10px]" style="font-family: var(--font-sans);">{platforms[0]}</span>
      {/if}
    </div>
  </div>

  <!-- Hover popover (desktop) -->
  {#if summary || (genres && genres.length > 0)}
    <div
      class="absolute bottom-full left-1/2 mb-2.5 hidden w-72 -translate-x-1/2 rounded-xl p-3.5 z-[99] pointer-events-none opacity-0 scale-95 origin-bottom transition-all duration-150 delay-[250ms] md:block md:group-hover:opacity-100 md:group-hover:scale-100"
      style="background: var(--color-base-surface); border: 1px solid var(--color-border); box-shadow: var(--shadow-xl);"
    >
      <div class="space-y-2.5">
        <div class="flex items-start justify-between gap-2 pb-2" style="border-bottom: 1px solid var(--color-border);">
          <span class="text-[14px] font-bold leading-tight line-clamp-1" style="color: var(--color-text-primary);">{title}</span>
          <div class="flex items-center gap-1.5 shrink-0">
            {#if metaScore}
              <span class="text-[9.5px] font-black px-1.5 py-0.5 rounded font-mono" style="background: {metaBadgeStyle.bg}; color: {metaBadgeStyle.text};">{metaScore}</span>
            {/if}
            {#if releaseYear}
              <span class="text-[11px] font-semibold" style="color: var(--color-text-tertiary);">{releaseYear}</span>
            {/if}
          </div>
        </div>

        {#if summary}
          <p class="text-[11.5px] leading-relaxed line-clamp-3" style="color: var(--color-text-secondary);">
            {summary}
          </p>
        {/if}

        {#if genres && genres.length > 0}
          <div class="flex flex-wrap gap-1.5 pt-0.5">
            {#each genres.slice(0, 3) as genre}
              <span class="text-[10px] font-semibold px-2 py-0.5 rounded-[0.4rem]" style="background: var(--color-base-raised); color: var(--color-text-secondary); border: 1px solid var(--color-border);">
                {genre}
              </span>
            {/each}
          </div>
        {/if}
      </div>
      <!-- Triangle pointer -->
      <div class="absolute top-full left-1/2 -translate-x-1/2 w-0 h-0" style="border-left: 6px solid transparent; border-right: 6px solid transparent; border-top: 6px solid var(--color-border);"></div>
    </div>
  {/if}
</a>
