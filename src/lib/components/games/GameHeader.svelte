<script lang="ts">
  import { auth } from '$lib/atproto/auth.svelte';

  interface Props {
    game: any;
    stats: { avgRating: string; count: number };
    steamReviewData: any;
    getProxiedUrl: (url: string | undefined | null, size?: string) => string;
    getCompanyPageHref: (name: string, role: string, logo?: string) => string;
    handleCompanyLogoLoad: (e: Event) => void;
    handleLogoError: (e: Event) => void;
    onLogClick: () => void;
    onChatClick: () => void;
    chatHref?: string;
  }

  let {
    game,
    stats,
    steamReviewData,
    getProxiedUrl,
    getCompanyPageHref,
    handleCompanyLogoLoad,
    handleLogoError,
    onLogClick,
    onChatClick,
    chatHref = '/groups'
  }: Props = $props();

  function getGenreIcon(genre: string): string {
    const name = genre.toLowerCase();
    if (name.includes('role-playing') || name.includes('rpg')) return 'shield';
    if (name.includes('adventure')) return 'explore';
    if (name.includes('shooter') || name.includes('fps')) return 'my_location';
    if (name.includes('action')) return 'bolt';
    if (name.includes('strategy') || name.includes('rts') || name.includes('tactical')) return 'account_tree';
    if (name.includes('indie')) return 'brush';
    if (name.includes('simulator') || name.includes('simulation')) return 'flight_takeoff';
    if (name.includes('racing') || name.includes('driving')) return 'sports_motorsports';
    if (name.includes('sport') || name.includes('sports')) return 'sports_soccer';
    if (name.includes('fighting')) return 'sports_martial_arts';
    if (name.includes('puzzle')) return 'extension';
    if (name.includes('platform')) return 'sports_gymnastics';
    if (name.includes('arcade')) return 'stadia_controller';
    if (name.includes('music')) return 'music_note';
    if (name.includes('card') || name.includes('board')) return 'playing_cards';
    if (name.includes('visual novel')) return 'menu_book';
    return 'sports_esports';
  }
</script>

{#snippet platformIcon(platform: string)}
  {@const name = platform.toLowerCase()}
  {#if name.includes('playstation') || name.includes('ps')}
    <svg class="w-3.5 h-3.5 text-[#0037AE] fill-current" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M8.984 2.596v17.547l3.915 1.261V6.688c0-.69.304-1.151.794-.991.636.18.76.814.76 1.505v5.875c2.441 1.193 4.362-.002 4.362-3.152 0-3.237-1.126-4.675-4.438-5.827-1.307-.448-3.728-1.186-5.39-1.502zm4.656 16.241l6.296-2.275c.715-.258.826-.625.246-.818-.586-.192-1.637-.139-2.357.123l-4.205 1.5V14.98l.24-.085s1.201-.42 2.913-.615c1.696-.18 3.785.03 5.437.661 1.848.601 2.04 1.472 1.576 2.072-.465.6-1.622 1.036-1.622 1.036l-8.544 3.107V18.86zM1.807 18.6c-1.9-.545-2.214-1.668-1.352-2.32.801-.586 2.16-1.052 2.16-1.052l5.615-2.013v2.313L4.205 17c-.705.271-.825.632-.239.826.586.195 1.637.15 2.343-.12L8.247 17v2.074c-.12.03-.256.044-.39.073-1.939.331-3.996.196-6.038-.479z"/></svg>
  {:else if name.includes('xbox')}
    <svg class="w-3.5 h-3.5 text-[#107C10] fill-current" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M4.102 21.033C6.211 22.881 8.977 24 12 24c3.026 0 5.789-1.119 7.902-2.967 1.877-1.912-4.316-8.709-7.902-11.417-3.582 2.708-9.779 9.505-7.898 11.417zm11.16-14.406c2.5 2.961 7.484 10.313 6.076 12.912C23.002 17.48 24 14.861 24 12.004c0-3.34-1.365-6.362-3.57-8.536 0 0-.027-.022-.082-.042-.063-.022-.152-.045-.281-.045-.592 0-1.985.434-4.805 3.246zM3.654 3.426c-.057.02-.082.041-.086.042C1.365 5.642 0 8.664 0 12.004c0 2.854.998 5.473 2.661 7.533-1.401-2.605 3.579-9.951 6.08-12.91-2.82-2.813-4.216-3.245-4.806-3.245-.131 0-.223.021-.281.046v-.002zM12 3.551S9.055 1.828 6.755 1.746c-.903-.033-1.454.295-1.521.339C7.379.646 9.659 0 11.984 0H12c2.334 0 4.605.646 6.766 2.085-.068-.046-.615-.372-1.52-.339C14.946 1.828 12 3.545 12 3.545v.006z"/></svg>
  {:else if name.includes('nintendo') || name.includes('switch') || name.includes('wii') || name.includes('gamecube') || name.includes('nes') || name.includes('snes') || name.includes('gba')}
    <svg class="w-3.5 h-3.5 text-[#E60012] fill-current" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M0 .6h7.1l9.85 15.9V.6H24v22.8h-7.04L7.06 7.5v15.9H0V.6"/></svg>
  {:else if name.includes('mac') || name.includes('os x')}
    <svg class="w-3.5 h-3.5 text-[#1d1d1f] fill-current" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M16.365 1.43c0 1.14-.427 2.188-1.105 2.961-.734.83-1.932 1.47-3.006 1.384-.136-1.086.392-2.246 1.11-3.02.73-.79 1.986-1.36 3-1.325zm4.209 16.02c-.593 1.33-.878 1.922-1.642 3.09-1.067 1.633-2.574 3.668-4.438 3.683-1.657.017-2.084-1.08-4.334-1.068-2.249.013-2.718 1.089-4.375 1.072-1.863-.015-3.29-1.854-4.357-3.487C-1.555 16.21-.919 10.87 1.9 8.48c1.996-1.694 5.153-1.85 7.262-.83 1.993.962 2.817 1.03 4.942-.002 1.906-.927 4.772-.835 6.728.748-4.67 2.563-3.913 9.27-.258 11.053z"/></svg>
  {:else if name.includes('linux')}
    <svg class="w-3.5 h-3.5 text-[#f59e0b] fill-current" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M12 1c-2.27 0-4.1 2.26-4.1 5.04 0 1.52.5 2.89 1.3 3.81-.08.29-.2.82-.2 1.15 0 .43.17.8.44 1.08-.92.44-1.94 1.12-2.76 2.15C5.51 15.72 5 17.66 5 20v1h14v-1c0-2.34-.51-4.28-1.68-5.77-.82-1.03-1.84-1.71-2.76-2.15.27-.28.44-.65.44-1.08 0-.33-.12-.86-.2-1.15.8-.92 1.3-2.29 1.3-3.81C16.1 3.26 14.27 1 12 1zm-1.5 3.5c.41 0 .75.45.75 1s-.34 1-.75 1-.75-.45-.75-1 .34-1 .75-1zm3 0c.41 0 .75.45.75 1s-.34 1-.75 1-.75-.45-.75-1 .34-1 .75-1zM9 15.5c.9.47 1.91.75 3 .75s2.1-.28 3-.75c.92.39 2.57 1.37 3.16 3.75H5.84c.59-2.38 2.24-3.36 3.16-3.75z"/></svg>
  {:else if name.includes('pc') || name.includes('windows') || name.includes('steam') || name.includes('computer')}
    <svg class="w-3.5 h-3.5 text-[#0078D4] fill-current" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M0,0H11.377V11.372H0ZM12.623,0H24V11.372H12.623ZM0,12.623H11.377V24H0Zm12.623,0H24V24H12.623"/></svg>
  {:else}
    <span class="material-symbols-outlined text-[14px]" style="color: var(--color-text-tertiary); font-variation-settings: 'wght' 300;">sports_esports</span>
  {/if}
{/snippet}

<div class="relative flex min-h-0 flex-col items-start overflow-hidden rounded-[1.5rem] p-6 sm:p-7 md:p-8 z-10 surface-card border border-[var(--color-border)] shadow-sm">
  
  <!-- Subtle soft glow backdrop instead of a muddy blurred poster -->
  {#if game.coverUrl}
    <div class="absolute inset-0 overflow-hidden pointer-events-none z-0">
      <div class="absolute inset-0 bg-gradient-to-t from-[var(--color-base-surface)] via-transparent to-transparent z-10"></div>
      <img 
        src={getProxiedUrl(game.coverUrl)} 
        alt="" 
        class="w-full h-full object-cover scale-150 filter blur-[100px] opacity-[0.12]"
      />
    </div>
  {/if}

  <!-- Content layout -->
  <div class="relative z-20 flex w-full flex-col lg:flex-row items-stretch lg:items-start gap-6 lg:gap-8">
    <!-- Poster Art -->
    <div class="hidden sm:block w-36 lg:w-44 flex-shrink-0 overflow-hidden rounded-2xl aspect-[2/3] self-start" style="background: var(--color-base-raised); border: 1px solid var(--color-border); box-shadow: var(--shadow-md);">
      <img src={getProxiedUrl(game.coverUrl)} alt={game.title} class="w-full h-full object-cover" />
    </div>

    <!-- Center Info Column -->
    <div class="flex flex-col gap-4 flex-1 min-w-0">
      <!-- Title Row -->
      <div class="flex items-start gap-4">
        <div class="w-20 flex-shrink-0 overflow-hidden rounded-xl aspect-[2/3] sm:hidden" style="background: var(--color-base-raised); border: 1px solid var(--color-border); box-shadow: var(--shadow-md);">
          <img src={getProxiedUrl(game.coverUrl)} alt={game.title} class="w-full h-full object-cover" />
        </div>
        <div class="flex-1 min-w-0">
          <h1 class="font-sans font-extrabold text-[22px] sm:text-[28px] lg:text-[32px] leading-tight tracking-tight text-[var(--color-text-primary)]">
            {game.title}
            {#if game.releaseYear}
              <span class="font-semibold text-[15px] sm:text-[18px] text-[var(--color-text-tertiary)] ml-2">({game.releaseYear})</span>
            {/if}
          </h1>
        </div>
      </div>

      <!-- Metadata Details (Row 1: DEV & PUB | Row 2: GENRES & PLATS) -->
      <div class="flex flex-col gap-3 pt-1">
        <!-- Row 1: DEV & PUB -->
        <div class="flex items-center gap-x-5 gap-y-2.5 flex-wrap">
          {#if game.developers && game.developers.length > 0}
            <div class="flex items-center gap-2 flex-wrap">
              <span class="text-[10px] font-bold uppercase tracking-widest text-[var(--color-text-tertiary)] flex items-center gap-1 font-sans shrink-0">
                <span class="material-symbols-outlined text-[13px]">code</span>
                DEV
              </span>
              <div class="flex items-center gap-1.5 flex-wrap">
                {#each game.developers as dev}
                  <a 
                    href={getCompanyPageHref(dev.name, 'developer', dev.logoUrl)} 
                    class="inline-flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-full surface-card border border-[var(--color-border)] hover:border-[var(--color-border-strong)] transition-all group cursor-pointer shadow-xs"
                  >
                    {#if dev.logoUrl}
                      <div class="h-6 w-auto min-w-[24px] max-w-[64px] px-1.5 py-0.5 rounded-md bg-white border border-black/10 flex items-center justify-center shrink-0 shadow-xs">
                        <img src={getProxiedUrl(dev.logoUrl.replace(/\.jpg$/i, '.png'), 'logo_med')} alt={dev.name} class="max-h-full max-w-full object-contain" />
                      </div>
                    {:else}
                      <div class="w-6 h-6 rounded-md bg-[var(--color-base-raised)] flex items-center justify-center shrink-0 border border-[var(--color-border)]">
                        <span class="material-symbols-outlined text-[13px] text-[var(--color-text-tertiary)]">business</span>
                      </div>
                    {/if}
                    <span class="text-[12px] font-semibold text-[var(--color-text-secondary)] group-hover:text-[var(--color-text-primary)] transition-colors">{dev.name}</span>
                  </a>
                {/each}
              </div>
            </div>
          {/if}

          {#if game.developers?.length && game.publishers?.length}
            <span class="hidden sm:inline-block w-1 h-1 rounded-full bg-[var(--color-border-strong)]"></span>
          {/if}

          {#if game.publishers && game.publishers.length > 0}
            <div class="flex items-center gap-2 flex-wrap">
              <span class="text-[10px] font-bold uppercase tracking-widest text-[var(--color-text-tertiary)] flex items-center gap-1 font-sans shrink-0">
                <span class="material-symbols-outlined text-[13px]">domain</span>
                PUB
              </span>
              <div class="flex items-center gap-1.5 flex-wrap">
                {#each game.publishers as pub}
                  <a 
                    href={getCompanyPageHref(pub.name, 'publisher', pub.logoUrl)} 
                    class="inline-flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-full surface-card border border-[var(--color-border)] hover:border-[var(--color-border-strong)] transition-all group cursor-pointer shadow-xs"
                  >
                    {#if pub.logoUrl}
                      <div class="h-6 w-auto min-w-[24px] max-w-[64px] px-1.5 py-0.5 rounded-md bg-white border border-black/10 flex items-center justify-center shrink-0 shadow-xs">
                        <img src={getProxiedUrl(pub.logoUrl.replace(/\.jpg$/i, '.png'), 'logo_med')} alt={pub.name} class="max-h-full max-w-full object-contain" />
                      </div>
                    {:else}
                      <div class="w-6 h-6 rounded-md bg-[var(--color-base-raised)] flex items-center justify-center shrink-0 border border-[var(--color-border)]">
                        <span class="material-symbols-outlined text-[13px] text-[var(--color-text-tertiary)]">domain</span>
                      </div>
                    {/if}
                    <span class="text-[12px] font-semibold text-[var(--color-text-secondary)] group-hover:text-[var(--color-text-primary)] transition-colors">{pub.name}</span>
                  </a>
                {/each}
              </div>
            </div>
          {/if}
        </div>

        <!-- Row 2: GENRES & PLATS -->
        <div class="flex items-center gap-x-5 gap-y-2.5 flex-wrap">
          {#if game.genres && game.genres.length > 0}
            <div class="flex items-center gap-2 flex-wrap">
              <span class="text-[10px] font-bold uppercase tracking-widest text-[var(--color-text-tertiary)] flex items-center gap-1 font-sans shrink-0">
                <span class="material-symbols-outlined text-[13px]">category</span>
                GENRES
              </span>
              <div class="flex items-center gap-1.5 flex-wrap">
                {#each game.genres as genre}
                  <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full surface-card border border-[var(--color-border)] text-[12px] font-semibold text-[var(--color-text-secondary)] shadow-xs">
                    <span class="material-symbols-outlined text-[13px] text-[var(--color-text-tertiary)]">{getGenreIcon(genre)}</span>
                    {genre}
                  </span>
                {/each}
              </div>
            </div>
          {/if}

          {#if game.genres?.length && game.platforms?.length}
            <span class="hidden sm:inline-block w-1 h-1 rounded-full bg-[var(--color-border-strong)]"></span>
          {/if}

          {#if game.platforms && game.platforms.length > 0}
            <div class="flex items-center gap-2 flex-wrap">
              <span class="text-[10px] font-bold uppercase tracking-widest text-[var(--color-text-tertiary)] flex items-center gap-1 font-sans shrink-0">
                <span class="material-symbols-outlined text-[13px]">dns</span>
                PLATS
              </span>
              <div class="flex items-center gap-1.5 flex-wrap">
                {#each game.platforms as platform}
                  <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full surface-card border border-[var(--color-border)] text-[11px] font-semibold text-[var(--color-text-secondary)] shadow-xs">
                    {@render platformIcon(platform)}
                    {platform}
                  </span>
                {/each}
              </div>
            </div>
          {/if}
        </div>
      </div>

      <!-- Ratings & Scores -->
      <div class="flex flex-wrap items-center gap-2.5 pt-3 mt-auto">
        {#if game.rating}
          <div class="flex items-center gap-1.5 px-3 py-1 rounded-full border border-[var(--color-border)] bg-[var(--color-base-raised)] shadow-xs">
            <div class="w-2 h-2 rounded-full bg-[#10b981]"></div>
            <span class="text-[12px] font-bold text-[var(--color-text-primary)]">IGDB {game.rating}%</span>
          </div>
        {/if}
        {#if stats.avgRating !== '-'}
          <div class="flex items-center gap-1.5 px-3 py-1 rounded-full border border-[var(--color-border)] bg-[var(--color-base-raised)] shadow-xs">
            <span class="material-symbols-outlined text-[13px] text-[#f59e0b]" style="font-variation-settings: 'FILL' 1;">star</span>
            <span class="text-[12px] font-bold text-[var(--color-text-primary)]">{stats.avgRating} <span class="text-[var(--color-text-tertiary)] font-normal">({stats.count})</span></span>
          </div>
        {/if}
        {#if steamReviewData?.metacritic}
          <a href={steamReviewData.metacritic.url} target="_blank" rel="noopener noreferrer" class="flex items-center gap-1.5 px-3 py-1 rounded-full border border-[var(--color-border)] bg-[var(--color-base-raised)] hover:border-[var(--color-border-strong)] transition-all shadow-xs">
            <div class="w-2 h-2 rounded-full" class:bg-[#10b981]={steamReviewData.metacritic.score >= 75} class:bg-[#f59e0b]={steamReviewData.metacritic.score >= 50 && steamReviewData.metacritic.score < 75} class:bg-[#ef4444]={steamReviewData.metacritic.score < 50}></div>
            <span class="text-[12px] font-bold text-[var(--color-text-primary)]">Metacritic {steamReviewData.metacritic.score}</span>
          </a>
        {/if}
        {#if steamReviewData?.steam}
          <a href="https://store.steampowered.com/app/{game.steamAppId}" target="_blank" rel="noopener noreferrer" class="flex items-center gap-1.5 px-3 py-1 rounded-full border border-[var(--color-border)] bg-[var(--color-base-raised)] hover:border-[var(--color-border-strong)] transition-all shadow-xs">
            <div class="w-2 h-2 rounded-full bg-[#3b82f6]"></div>
            <span class="text-[12px] font-bold text-[var(--color-text-primary)]">Steam {steamReviewData.steam.percent}%</span>
            <span class="text-[10px] text-[var(--color-text-tertiary)]">({steamReviewData.steam.desc})</span>
          </a>
        {/if}
      </div>

    </div>

    <!-- Right Column: Actions -->
    <div class="flex-shrink-0 w-full lg:w-48 flex flex-col gap-2.5 self-center lg:self-start lg:pt-1">
      <button
        type="button"
        onclick={onLogClick}
        class="group flex h-[44px] w-full items-center justify-center gap-2 rounded-xl transition-all focus:outline-none hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
        style="background: var(--color-text-primary); color: var(--color-base-surface); box-shadow: var(--shadow-sm);"
      >
        <span class="material-symbols-outlined text-[18px]">add</span>
        <span class="text-[13px] font-bold tracking-wide">Log Game</span>
      </button>

      {#if game.steamAppId}
        <a
          href={`https://store.steampowered.com/app/${encodeURIComponent(String(game.steamAppId))}`}
          target="_blank"
          rel="noopener noreferrer"
          class="flex h-[40px] w-full items-center justify-center gap-2 rounded-xl transition-all surface-card border border-[var(--color-border)] hover:border-[var(--color-border-strong)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:scale-[1.01]"
        >
          <span class="material-symbols-outlined text-[15px]">open_in_new</span>
          <span class="text-[12.5px] font-semibold">Steam</span>
        </a>
      {/if}

      <a
        href={chatHref}
        data-sveltekit-reload
        onclick={onChatClick}
        class="flex h-[40px] w-full items-center justify-center gap-2 rounded-xl transition-all surface-card border border-[var(--color-border)] hover:border-[var(--color-border-strong)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:scale-[1.01]"
      >
        <span class="material-symbols-outlined text-[15px]">forum</span>
        <span class="text-[12.5px] font-semibold">Chat</span>
      </a>
    </div>
  </div>
</div>
