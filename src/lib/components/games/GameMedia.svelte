<script lang="ts">
  import { slide, fade, scale } from 'svelte/transition';
  import GameCard from '$lib/components/GameCard.svelte';
  import { getGameHref } from '$lib/games';

  interface Props {
    game: any;
    posterGallery: any[];
    getProxiedUrl: (url: string | undefined | null, size?: string) => string;
  }

  let { game, posterGallery, getProxiedUrl }: Props = $props();

  let isVideosCollapsed = $state(false);
  let isScreenshotsCollapsed = $state(false);
  let isPostersCollapsed = $state(false);

  // Video playback lazy load state
  let playingVideos = $state<Record<string, boolean>>({});

  // Carousel refs and indices
  let screenshotCarouselRef = $state<HTMLDivElement | null>(null);
  let activeScreenshotCarouselIndex = $state(0);

  let videosCarouselRef = $state<HTMLDivElement | null>(null);
  let activeVideosCarouselIndex = $state(0);

  let postersCarouselRef = $state<HTMLDivElement | null>(null);
  let activePostersCarouselIndex = $state(0);

  let similarGamesCarouselRef = $state<HTMLDivElement | null>(null);
  let activeSimilarGamesCarouselIndex = $state(0);

  let dlcsCarouselRef = $state<HTMLDivElement | null>(null);
  let activeDlcsCarouselIndex = $state(0);

  // Lightbox screenshot gallery state
  let activeScreenshotIndex = $state<number | null>(null);
  let activePosterIndex = $state<number | null>(null);

  // Carousel scroll helpers
  function handleCarouselScroll(e: Event) {
    const el = e.currentTarget as HTMLDivElement;
    const scrollLeft = el.scrollLeft;
    const itemWidth = el.querySelector('button')?.clientWidth || 300;
    const gap = 16;
    const step = itemWidth + gap;
    activeScreenshotCarouselIndex = Math.min(
      game.screenshotUrls.length - 1,
      Math.max(0, Math.round(scrollLeft / step))
    );
  }

  function scrollCarousel(direction: 'left' | 'right') {
    if (!screenshotCarouselRef) return;
    const itemWidth = screenshotCarouselRef.querySelector('button')?.clientWidth || 300;
    const gap = 16;
    const step = itemWidth + gap;
    const scrollAmount = direction === 'left' ? -step : step;
    screenshotCarouselRef.scrollBy({ left: scrollAmount, behavior: 'smooth' });
  }

  function scrollToScreenshotIndex(index: number) {
    if (!screenshotCarouselRef) return;
    const itemWidth = screenshotCarouselRef.querySelector('button')?.clientWidth || 300;
    const gap = 16;
    const step = itemWidth + gap;
    screenshotCarouselRef.scrollTo({ left: index * step, behavior: 'smooth' });
  }

  // Videos carousel
  function handleVideosCarouselScroll(e: Event) {
    const el = e.currentTarget as HTMLDivElement;
    const scrollLeft = el.scrollLeft;
    const itemWidth = el.querySelector('.group')?.clientWidth || 340;
    const gap = 16;
    const step = itemWidth + gap;
    activeVideosCarouselIndex = Math.min(
      game.videos.length - 1,
      Math.max(0, Math.round(scrollLeft / step))
    );
  }

  function scrollVideosCarousel(direction: 'left' | 'right') {
    if (!videosCarouselRef) return;
    const itemWidth = videosCarouselRef.querySelector('.group')?.clientWidth || 340;
    const gap = 16;
    const step = itemWidth + gap;
    const scrollAmount = direction === 'left' ? -step : step;
    videosCarouselRef.scrollBy({ left: scrollAmount, behavior: 'smooth' });
  }

  function scrollToVideoIndex(index: number) {
    if (!videosCarouselRef) return;
    const itemWidth = videosCarouselRef.querySelector('.group')?.clientWidth || 340;
    const gap = 16;
    const step = itemWidth + gap;
    videosCarouselRef.scrollTo({ left: index * step, behavior: 'smooth' });
  }

  // Posters carousel
  function handlePostersCarouselScroll(e: Event) {
    const el = e.currentTarget as HTMLDivElement;
    const scrollLeft = el.scrollLeft;
    const itemWidth = el.querySelector('.poster-card')?.clientWidth || 180;
    const gap = 16;
    const step = itemWidth + gap;
    activePostersCarouselIndex = Math.min(
      posterGallery.length - 1,
      Math.max(0, Math.round(scrollLeft / step))
    );
  }

  function scrollPostersCarousel(direction: 'left' | 'right') {
    if (!postersCarouselRef) return;
    const itemWidth = postersCarouselRef.querySelector('.poster-card')?.clientWidth || 180;
    const gap = 16;
    const step = itemWidth + gap;
    postersCarouselRef.scrollBy({ left: direction === 'left' ? -step : step, behavior: 'smooth' });
  }

  function scrollToPosterIndex(index: number) {
    if (!postersCarouselRef) return;
    const itemWidth = postersCarouselRef.querySelector('.poster-card')?.clientWidth || 180;
    const gap = 16;
    const step = itemWidth + gap;
    postersCarouselRef.scrollTo({ left: index * step, behavior: 'smooth' });
  }

  // Similar games
  function handleSimilarGamesCarouselScroll(e: Event) {
    const el = e.currentTarget as HTMLDivElement;
    const itemWidth = el.querySelector('.similar-game-card')?.clientWidth || 180;
    const gap = 16;
    const step = itemWidth + gap;
    activeSimilarGamesCarouselIndex = Math.min(
      (game?.similarGames?.length || 1) - 1,
      Math.max(0, Math.round(el.scrollLeft / step))
    );
  }

  function scrollSimilarGamesCarousel(direction: 'left' | 'right') {
    if (!similarGamesCarouselRef) return;
    const itemWidth = similarGamesCarouselRef.querySelector('.similar-game-card')?.clientWidth || 180;
    const gap = 16;
    const step = itemWidth + gap;
    similarGamesCarouselRef.scrollBy({ left: direction === 'left' ? -step : step, behavior: 'smooth' });
  }

  function scrollToSimilarGameIndex(index: number) {
    if (!similarGamesCarouselRef) return;
    const itemWidth = similarGamesCarouselRef.querySelector('.similar-game-card')?.clientWidth || 180;
    const gap = 16;
    const step = itemWidth + gap;
    similarGamesCarouselRef.scrollTo({ left: index * step, behavior: 'smooth' });
  }

  // DLCs
  function handleDlcsCarouselScroll(e: Event) {
    const el = e.currentTarget as HTMLDivElement;
    const itemWidth = el.querySelector('.dlc-card')?.clientWidth || 140;
    const gap = 16;
    const step = itemWidth + gap;
    activeDlcsCarouselIndex = Math.min(
      (game?.dlcs?.length || 1) - 1,
      Math.max(0, Math.round(el.scrollLeft / step))
    );
  }

  function scrollDlcsCarousel(direction: 'left' | 'right') {
    if (!dlcsCarouselRef) return;
    const itemWidth = dlcsCarouselRef.querySelector('.dlc-card')?.clientWidth || 140;
    const gap = 16;
    const step = itemWidth + gap;
    dlcsCarouselRef.scrollBy({ left: direction === 'left' ? -step : step, behavior: 'smooth' });
  }

  function scrollToDlcIndex(index: number) {
    if (!dlcsCarouselRef) return;
    const itemWidth = dlcsCarouselRef.querySelector('.dlc-card')?.clientWidth || 140;
    const gap = 16;
    const step = itemWidth + gap;
    dlcsCarouselRef.scrollTo({ left: index * step, behavior: 'smooth' });
  }

  const inactiveDotClass =
    'h-1.5 w-1.5 rounded-full bg-white/20 transition-all duration-300 focus:outline-none cursor-pointer hover:bg-white/40';
  const activeDotClass =
    'h-1.5 w-5 rounded-full bg-white shadow-sm transition-all duration-300 focus:outline-none cursor-pointer';

  // Lightbox handlers
  function openLightbox(index: number) {
    activeScreenshotIndex = index;
  }

  function closeLightbox() {
    activeScreenshotIndex = null;
  }

  function openPosterLightbox(index: number) {
    activePosterIndex = index;
  }

  function closePosterLightbox() {
    activePosterIndex = null;
  }

  function nextScreenshot() {
    if (activeScreenshotIndex === null || !game) return;
    activeScreenshotIndex = (activeScreenshotIndex + 1) % game.screenshotUrls.length;
  }

  function prevScreenshot() {
    if (activeScreenshotIndex === null || !game) return;
    activeScreenshotIndex = (activeScreenshotIndex - 1 + game.screenshotUrls.length) % game.screenshotUrls.length;
  }

  function nextPoster() {
    if (activePosterIndex === null || posterGallery.length === 0) return;
    activePosterIndex = (activePosterIndex + 1) % posterGallery.length;
  }

  function prevPoster() {
    if (activePosterIndex === null || posterGallery.length === 0) return;
    activePosterIndex = (activePosterIndex - 1 + posterGallery.length) % posterGallery.length;
  }

  // Keyboard bindings for Lightbox
  $effect(() => {
    if (activeScreenshotIndex === null) return;

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') closeLightbox();
      else if (e.key === 'ArrowRight') nextScreenshot();
      else if (e.key === 'ArrowLeft') prevScreenshot();
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  $effect(() => {
    if (activePosterIndex === null) return;

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') closePosterLightbox();
      else if (e.key === 'ArrowRight') nextPoster();
      else if (e.key === 'ArrowLeft') prevPoster();
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });
</script>

<div class="space-y-6 sm:space-y-7">
  <!-- Videos Section -->
  {#if game.videos && game.videos.length > 0}
    <div class="space-y-4 pt-4 text-left">
      <button
        onclick={() => isVideosCollapsed = !isVideosCollapsed}
        class="flex items-center gap-2 text-left focus:outline-none group/title cursor-pointer border-b border-[#262626]/40 pb-2.5 w-full"
      >
        <span class="material-symbols-outlined text-[18px] sm:text-[16px] text-zinc-500 group-hover/title:text-white transition-all transform duration-200" class:-rotate-90={isVideosCollapsed}>
          keyboard_arrow_down
        </span>
        <h3 class="font-mono text-[11px] sm:text-[10px] uppercase tracking-wider text-[#bfc9c4] group-hover/title:text-white transition-colors">
          Trailers & Gameplay
        </h3>
      </button>
      
      {#if !isVideosCollapsed}
        <div transition:slide={{ duration: 250 }} class="space-y-4">
          <div class="relative group/netflix-row overflow-visible w-full">
            <!-- Left Scroll Arrow -->
            <button
              onclick={() => scrollVideosCarousel('left')}
              class="theme-carousel-arrow left"
              aria-label="Scroll left"
            >
              <span class="material-symbols-outlined text-[28px]">chevron_left</span>
            </button>

            <div 
              bind:this={videosCarouselRef}
              onscroll={handleVideosCarouselScroll}
              class="flex gap-4 overflow-x-auto hide-scrollbar snap-x py-3 px-2 scroll-smooth overflow-y-visible"
            >
              {#each game.videos as video (video.videoId)}
                <div class="snap-start shrink-0 w-[min(82vw,20rem)] sm:w-[20rem] md:w-[340px] space-y-2 group/video transition-all duration-300 hover:scale-[1.02] hover:z-20">
                  <div class="relative w-full aspect-video rounded-xl overflow-hidden border border-[var(--color-border)] surface-card group-hover/video:border-white/30 transition-all duration-300 shadow-md">
                    {#if playingVideos[video.videoId]}
                      <iframe
                        src="https://www.youtube.com/embed/{video.videoId}?autoplay=1"
                        title={video.name}
                        frameborder="0"
                        width="100%"
                        height="100%"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                        allowfullscreen
                        class="absolute inset-0 w-full h-full border-0 block"
                      ></iframe>
                    {:else}
                      <button
                        onclick={() => playingVideos[video.videoId] = true}
                        class="relative w-full h-full p-0 m-0 border-0 bg-transparent block focus:outline-none cursor-pointer group/btn"
                        aria-label="Play {video.name}"
                      >
                        <!-- Thumbnail -->
                        <img
                          src="https://i.ytimg.com/vi/{video.videoId}/mqdefault.jpg"
                          alt={video.name}
                          class="w-full h-full object-cover group-hover/video:scale-105 transition-transform duration-500 ease-out"
                        />
                        <!-- Subtle dark wash on hover only -->
                        <div class="absolute inset-0 bg-black/0 group-hover/video:bg-black/30 transition-colors duration-300"></div>

                        <!-- Center play button: crisp white button that scales in on hover -->
                        <div class="absolute inset-0 flex items-center justify-center opacity-0 group-hover/video:opacity-100 transition-all duration-200 pointer-events-none">
                          <div class="w-13 h-13 rounded-full bg-white text-black flex items-center justify-center shadow-2xl transform scale-90 group-hover/video:scale-100 transition-transform duration-200">
                            <svg class="w-6 h-6 fill-current translate-x-0.5" viewBox="0 0 24 24">
                              <path d="M8 5v14l11-7z"/>
                            </svg>
                          </div>
                        </div>

                        <!-- Bottom-right indicator badge: keeps center art 100% clean and unobstructed -->
                        <div class="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded-md bg-black/75 backdrop-blur-md border border-white/15 flex items-center gap-1.5 text-white shadow-md pointer-events-none group-hover/video:opacity-0 transition-opacity duration-200">
                          <svg class="w-3 h-3 fill-[#ff0000]" viewBox="0 0 24 24">
                            <path d="M8 5v14l11-7z"/>
                          </svg>
                          <span class="text-[10.5px] font-bold tracking-wide font-sans">Trailer</span>
                        </div>
                      </button>
                    {/if}
                  </div>
                  <div class="px-0.5 space-y-0.5">
                    <div class="font-sans text-[12px] font-semibold text-[var(--color-text-secondary)] group-hover/video:text-[var(--color-text-primary)] transition-colors truncate">
                      {video.name || 'Trailer / Gameplay'}
                    </div>
                    <div class="font-mono text-[9px] uppercase tracking-widest text-[var(--color-text-tertiary)]">
                      YouTube · Trailer
                    </div>
                  </div>
                </div>
              {/each}
            </div>

            <!-- Right Scroll Arrow -->
            <button
              onclick={() => scrollVideosCarousel('right')}
              class="theme-carousel-arrow right"
              aria-label="Scroll right"
            >
              <span class="material-symbols-outlined text-[28px]">chevron_right</span>
            </button>
          </div>

          <!-- Dots indicator -->
          <div class="flex justify-center items-center gap-1.5 py-2">
            {#each game.videos as _, i}
              <button
                onclick={() => scrollToVideoIndex(i)}
                class={activeVideosCarouselIndex === i ? activeDotClass : inactiveDotClass}
                aria-label="Go to video {i + 1}"
              ></button>
            {/each}
          </div>
        </div>
      {/if}
    </div>
  {/if}
  
  <!-- Screenshots carousel row -->
  {#if game.screenshotUrls && game.screenshotUrls.length > 0}
    <div class="space-y-4 pt-4 text-left">
      <button
        onclick={() => isScreenshotsCollapsed = !isScreenshotsCollapsed}
        class="flex items-center gap-2 text-left focus:outline-none group/title cursor-pointer border-b border-[#262626]/40 pb-2.5 w-full"
      >
        <span class="material-symbols-outlined text-[18px] sm:text-[16px] text-zinc-500 group-hover/title:text-white transition-all transform duration-200" class:-rotate-90={isScreenshotsCollapsed}>
          keyboard_arrow_down
        </span>
        <h3 class="font-mono text-[11px] sm:text-[10px] uppercase tracking-wider text-[#bfc9c4] group-hover/title:text-white transition-colors">
          Screenshots
        </h3>
      </button>
      
      {#if !isScreenshotsCollapsed}
        <div transition:slide={{ duration: 250 }} class="space-y-4">
          <div class="relative group/netflix-row overflow-visible w-full">
            <!-- Left Scroll Arrow -->
            <button
              onclick={() => scrollCarousel('left')}
              class="theme-carousel-arrow left"
              aria-label="Scroll left"
            >
              <span class="material-symbols-outlined text-[28px]">chevron_left</span>
            </button>

            <div 
              bind:this={screenshotCarouselRef}
              onscroll={handleCarouselScroll}
              class="flex gap-4 overflow-x-auto hide-scrollbar snap-x py-3 px-2 scroll-smooth overflow-y-visible"
            >
              {#each game.screenshotUrls as screenshot, i (screenshot)}
                <button
                  onclick={() => openLightbox(i)}
                  aria-label="View screenshot {i + 1} for {game.title}"
                  class="surface-card border border-[var(--color-border)] snap-start shrink-0 w-[min(78vw,18rem)] sm:w-[18rem] md:w-[300px] aspect-[16/10] rounded-xl overflow-hidden hover:border-white/30 transition-all cursor-pointer focus:outline-none hover:scale-[1.02] hover:z-20 hover:shadow-xl duration-300"
                >
                  <img src={getProxiedUrl(screenshot)} alt="" class="w-full h-full object-cover transition-transform duration-300" />
                </button>
              {/each}
            </div>

            <!-- Right Scroll Arrow -->
            <button
              onclick={() => scrollCarousel('right')}
              class="theme-carousel-arrow right"
              aria-label="Scroll right"
            >
              <span class="material-symbols-outlined text-[28px]">chevron_right</span>
            </button>
          </div>

          <!-- Dots indicator -->
          <div class="flex justify-center items-center gap-1.5 py-2">
            {#each game.screenshotUrls as _, i}
              <button
                onclick={() => scrollToScreenshotIndex(i)}
                class={activeScreenshotCarouselIndex === i ? activeDotClass : inactiveDotClass}
                aria-label="Go to screenshot {i + 1}"
              ></button>
            {/each}
          </div>
        </div>
      {/if}
    </div>
  {/if}
  
  <!-- DLCs & Expansions Section -->
  {#if game.dlcs && game.dlcs.length > 0}
    <div class="space-y-4 pt-6 border-t border-[#262626] text-left mt-6">
      <h3 class="font-sans font-bold text-[15px] sm:text-[18px] text-white tracking-tight uppercase flex items-center gap-2 leading-tight">
        <span class="material-symbols-outlined text-[#f38020] text-[18px] sm:text-[20px]">extension</span>
        DLCs & Expansions
      </h3>
      
      <div class="relative group/netflix-row overflow-visible w-full">
        <!-- Left Scroll Arrow -->
        <button
          onclick={() => scrollDlcsCarousel('left')}
          class="theme-carousel-arrow left"
          aria-label="Scroll left"
        >
          <span class="material-symbols-outlined text-[28px]">chevron_left</span>
        </button>

        <div 
          bind:this={dlcsCarouselRef}
          onscroll={handleDlcsCarouselScroll}
          class="flex gap-4 overflow-x-auto hide-scrollbar snap-x py-3 px-2 scroll-smooth overflow-y-visible"
        >
          {#each game.dlcs as dlc (dlc.id)}
            <a
              href={getGameHref(dlc)}
              class="theme-panel-deep dlc-card snap-start shrink-0 w-[34vw] max-w-[132px] sm:w-[132px] md:w-[140px] group/dlc relative block rounded-sm p-2 hover:border-[#f38020] transition-all duration-300 hover:scale-105 hover:z-20 hover:shadow-2xl"
            >
              <div class="aspect-[2/3] rounded-sm overflow-hidden bg-zinc-900 border border-[#262626]/40 shadow-md">
                {#if dlc.coverUrl}
                  <img 
                    src={getProxiedUrl(dlc.coverUrl)} 
                    alt="" 
                    class="w-full h-full object-cover group-hover/dlc:scale-105 transition-transform duration-300" 
                  />
                {:else}
                  <div class="w-full h-full flex items-center justify-center text-zinc-600 font-mono text-[9px]">
                    NO COVER
                  </div>
                {/if}
              </div>
              <div class="mt-2 font-sans text-[10.5px] sm:text-[11px] font-bold text-white group-hover/dlc:text-[#f38020] line-clamp-2 transition-colors leading-tight">
                {dlc.title}
              </div>
            </a>
          {/each}
        </div>

        <!-- Right Scroll Arrow -->
        <button
          onclick={() => scrollDlcsCarousel('right')}
          class="theme-carousel-arrow right"
          aria-label="Scroll right"
        >
          <span class="material-symbols-outlined text-[28px]">chevron_right</span>
        </button>
      </div>

      <!-- Dots indicator -->
      <div class="flex justify-center items-center gap-1.5 py-2">
        {#each game.dlcs as _, i}
          <button
            onclick={() => scrollToDlcIndex(i)}
            class={activeDlcsCarouselIndex === i ? activeDotClass : inactiveDotClass}
            aria-label="Go to DLC {i + 1}"
          ></button>
        {/each}
      </div>
    </div>
  {/if}

  {#if game.similarGames && game.similarGames.length > 0}
    <div class="space-y-4 pt-6 border-t border-[#262626] text-left mt-6">
      <h3 class="font-sans font-bold text-[15px] sm:text-[18px] text-white tracking-tight uppercase flex items-center gap-2 leading-tight">
        <span class="material-symbols-outlined text-orange-400 text-[18px] sm:text-[20px]">auto_awesome</span>
        You May Also Like
      </h3>

      <div class="relative group/netflix-row overflow-visible w-full">
        <!-- Left Scroll Arrow -->
        <button
          onclick={() => scrollSimilarGamesCarousel('left')}
          class="theme-carousel-arrow left"
          aria-label="Scroll similar games left"
        >
          <span class="material-symbols-outlined text-[28px]">chevron_left</span>
        </button>

        <div
          bind:this={similarGamesCarouselRef}
          onscroll={handleSimilarGamesCarouselScroll}
          class="flex gap-4 overflow-x-auto hide-scrollbar snap-x py-3 px-2 scroll-smooth overflow-y-visible"
        >
          {#each game.similarGames as similar (similar.id)}
            <div class="similar-game-card snap-start shrink-0 w-[42vw] max-w-[170px] sm:w-[170px] md:w-[190px] group relative transition-all duration-300 hover:scale-105 hover:z-20 hover:shadow-2xl">
              <GameCard
                id={similar.id}
                title={similar.title}
                coverUrl={similar.coverUrl}
                releaseYear={similar.releaseYear}
                rating={similar.rating}
              />
            </div>
          {/each}
        </div>

        <!-- Right Scroll Arrow -->
        <button
          onclick={() => scrollSimilarGamesCarousel('right')}
          class="theme-carousel-arrow right"
          aria-label="Scroll similar games right"
        >
          <span class="material-symbols-outlined text-[28px]">chevron_right</span>
        </button>
      </div>

      <div class="flex justify-center items-center gap-1.5 py-2">
        {#each game.similarGames as _, i}
          <button
            onclick={() => scrollToSimilarGameIndex(i)}
            class={activeSimilarGamesCarouselIndex === i ? activeDotClass : inactiveDotClass}
            aria-label="Go to similar game {i + 1}"
          ></button>
        {/each}
      </div>
    </div>
  {/if}

  <!-- Poster Gallery -->
  {#if posterGallery.length > 0}
    <div class="pt-6 border-t border-[#262626]/60 mt-6 text-left space-y-4">
      <button
        onclick={() => isPostersCollapsed = !isPostersCollapsed}
        class="flex items-center gap-2 text-left focus:outline-none group/title cursor-pointer border-b border-[#262626]/40 pb-2.5 w-full"
      >
        <span class="material-symbols-outlined text-[18px] sm:text-[16px] text-zinc-500 group-hover/title:text-white transition-all transform duration-200" class:-rotate-90={isPostersCollapsed}>
          keyboard_arrow_down
        </span>
        <h4 class="font-mono text-[11px] sm:text-[10px] uppercase tracking-wider text-[#bfc9c4] group-hover/title:text-white transition-colors">Posters Gallery</h4>
      </button>

      {#if !isPostersCollapsed}
        <div transition:slide={{ duration: 250 }} class="space-y-4">
          <div class="relative group/netflix-row overflow-visible w-full">
            <!-- Left Scroll Arrow -->
            <button
              onclick={() => scrollPostersCarousel('left')}
              class="theme-carousel-arrow left"
              aria-label="Scroll posters left"
            >
              <span class="material-symbols-outlined text-[28px]">chevron_left</span>
            </button>

            <div
              bind:this={postersCarouselRef}
              onscroll={handlePostersCarouselScroll}
              class="flex gap-4 overflow-x-auto hide-scrollbar snap-x py-3 px-2 scroll-smooth overflow-y-visible"
            >
              {#each posterGallery as poster, i (poster.imageUrl)}
                <button
                  type="button"
                  onclick={() => openPosterLightbox(i)}
                  class="surface-card border border-[var(--color-border)] poster-card snap-start shrink-0 w-[38vw] max-w-[150px] sm:w-[160px] md:w-[180px] group/poster relative aspect-[2/3] rounded-xl overflow-hidden hover:border-white/30 transition-all cursor-pointer focus:outline-none hover:scale-[1.02] hover:z-20 hover:shadow-xl duration-300"
                  aria-label="View poster for {poster.title}"
                >
                  <img 
                    src={getProxiedUrl(poster.imageUrl)} 
                    alt="" 
                    class="w-full h-full object-cover group-hover/poster:scale-105 transition-transform duration-300" 
                  />
                  <div class="theme-media-overlay-top theme-on-media !absolute inset-x-0 top-0 p-3">
                    <div class="font-sans text-[10.5px] sm:text-[11px] font-bold line-clamp-2 leading-tight">{poster.title}</div>
                    <div class="theme-on-media-accent font-mono text-[8px] uppercase tracking-widest mt-1">{poster.label}</div>
                  </div>
                </button>
              {/each}
            </div>

            <!-- Right Scroll Arrow -->
            <button
              onclick={() => scrollPostersCarousel('right')}
              class="theme-carousel-arrow right"
              aria-label="Scroll right"
            >
              <span class="material-symbols-outlined text-[28px]">chevron_right</span>
            </button>
          </div>

          <div class="flex justify-center items-center gap-1.5 py-2">
            {#each posterGallery as _, i}
              <button
                onclick={() => scrollToPosterIndex(i)}
                class={activePostersCarouselIndex === i ? activeDotClass : inactiveDotClass}
                aria-label="Go to poster {i + 1}"
              ></button>
            {/each}
          </div>
        </div>
      {/if}
    </div>
  {/if}
</div>

<!-- Screenshots Lightbox Modal -->
{#if activeScreenshotIndex !== null}
  <div
    class="fixed inset-0 z-[100] bg-black/95 backdrop-blur-md"
    transition:fade={{ duration: 200 }}
    style="display: grid; place-items: center;"
    onclick={closeLightbox}
    onkeydown={(e) => { if (e.key === 'Escape') closeLightbox(); }}
    role="button"
    tabindex="-1"
    aria-label="Close screenshot lightbox"
  >
    <!-- Close Button wrapper -->
    <div style="position: absolute; top: 16px; right: 16px; z-index: 110;">
      <button
        onclick={(e) => { e.stopPropagation(); closeLightbox(); }}
        class="rounded-full bg-black/80 border border-white/20 hover:border-white text-white transition-all cursor-pointer flex items-center justify-center hover:scale-110 active:scale-95 shadow-xl"
        style="width: 44px; height: 44px;"
        aria-label="Close lightbox"
      >
        <span class="material-symbols-outlined" style="font-size: 22px;">close</span>
      </button>
    </div>

    <!-- Prev Button wrapper -->
    {#if game.screenshotUrls.length > 1}
      <div style="position: absolute; left: 12px; top: 50%; transform: translateY(-50%); z-index: 110;">
        <button
          onclick={(e) => { e.stopPropagation(); prevScreenshot(); }}
          class="rounded-full bg-black/80 border border-white/20 hover:border-[#f38020] hover:text-[#f38020] text-white transition-all cursor-pointer flex items-center justify-center hover:scale-110 active:scale-95 shadow-xl"
          style="width: 48px; height: 48px;"
          aria-label="Previous screenshot"
        >
          <span class="material-symbols-outlined" style="font-size: 32px;">chevron_left</span>
        </button>
      </div>

      <!-- Next Button wrapper -->
      <div style="position: absolute; right: 12px; top: 50%; transform: translateY(-50%); z-index: 110;">
        <button
          onclick={(e) => { e.stopPropagation(); nextScreenshot(); }}
          class="rounded-full bg-black/80 border border-white/20 hover:border-[#f38020] hover:text-[#f38020] text-white transition-all cursor-pointer flex items-center justify-center hover:scale-110 active:scale-95 shadow-xl"
          style="width: 48px; height: 48px;"
          aria-label="Next screenshot"
        >
          <span class="material-symbols-outlined" style="font-size: 32px;">chevron_right</span>
        </button>
      </div>
    {/if}

    <!-- Image (stops backdrop click) -->
    <div
      style="display: flex; flex-direction: column; align-items: center; gap: 12px; padding: 60px 80px; max-width: 100vw; max-height: 100dvh; box-sizing: border-box;"
      onclick={(e) => e.stopPropagation()}
      onkeydown={(e) => e.stopPropagation()}
      role="none"
    >
      <img
        src={getProxiedUrl(game.screenshotUrls[activeScreenshotIndex], '1080p')}
        alt=""
        class="shadow-2xl rounded-sm border border-white/10"
        style="max-width: 100%; max-height: 80vh; width: auto; height: auto; object-fit: contain; display: block;"
        transition:scale={{ start: 0.95, duration: 150 }}
      />
      <div class="font-mono text-[11px] text-[#bfc9c4]">
        Screenshot {activeScreenshotIndex + 1} of {game.screenshotUrls.length} · Source - IGDB
      </div>
    </div>
  </div>
{/if}

{#if activePosterIndex !== null}
  <div
    class="fixed inset-0 z-[100] bg-black/95 backdrop-blur-md"
    transition:fade={{ duration: 200 }}
    style="display: grid; place-items: center;"
    onclick={closePosterLightbox}
    onkeydown={(e) => { if (e.key === 'Escape') closePosterLightbox(); }}
    role="button"
    tabindex="-1"
    aria-label="Close poster lightbox"
  >
    <!-- Close Button wrapper -->
    <div style="position: absolute; top: 16px; right: 16px; z-index: 110;">
      <button
        onclick={(e) => { e.stopPropagation(); closePosterLightbox(); }}
        class="rounded-full bg-black/80 border border-white/20 hover:border-white text-white transition-all cursor-pointer flex items-center justify-center hover:scale-110 active:scale-95 shadow-xl"
        style="width: 44px; height: 44px;"
        aria-label="Close poster lightbox"
      >
        <span class="material-symbols-outlined" style="font-size: 22px;">close</span>
      </button>
    </div>

    <!-- Prev Button wrapper -->
    {#if posterGallery.length > 1}
      <div style="position: absolute; left: 12px; top: 50%; transform: translateY(-50%); z-index: 110;">
        <button
          onclick={(e) => { e.stopPropagation(); prevPoster(); }}
          class="rounded-full bg-black/80 border border-white/20 hover:border-[#f38020] hover:text-[#f38020] text-white transition-all cursor-pointer flex items-center justify-center hover:scale-110 active:scale-95 shadow-xl"
          style="width: 48px; height: 48px;"
          aria-label="Previous poster"
        >
          <span class="material-symbols-outlined" style="font-size: 32px;">chevron_left</span>
        </button>
      </div>

      <!-- Next Button wrapper -->
      <div style="position: absolute; right: 12px; top: 50%; transform: translateY(-50%); z-index: 110;">
        <button
          onclick={(e) => { e.stopPropagation(); nextPoster(); }}
          class="rounded-full bg-black/80 border border-white/20 hover:border-[#f38020] hover:text-[#f38020] text-white transition-all cursor-pointer flex items-center justify-center hover:scale-110 active:scale-95 shadow-xl"
          style="width: 48px; height: 48px;"
          aria-label="Next poster"
        >
          <span class="material-symbols-outlined" style="font-size: 32px;">chevron_right</span>
        </button>
      </div>
    {/if}

    <!-- Image (stops backdrop click) -->
    <div
      style="display: flex; flex-direction: column; align-items: center; gap: 12px; padding: 60px 80px; max-width: 100vw; max-height: 100dvh; box-sizing: border-box;"
      onclick={(e) => e.stopPropagation()}
      onkeydown={(e) => e.stopPropagation()}
      role="none"
    >
      <img
        src={getProxiedUrl(posterGallery[activePosterIndex].imageUrl, '1080p')}
        alt={posterGallery[activePosterIndex].title}
        class="shadow-2xl rounded-sm border border-white/10"
        style="max-width: 100%; max-height: 78vh; width: auto; height: auto; object-fit: contain; display: block;"
        transition:scale={{ start: 0.95, duration: 150 }}
      />
      <div class="font-mono text-[11px] text-[#bfc9c4]">
        {posterGallery[activePosterIndex].label} · {activePosterIndex + 1} of {posterGallery.length} · Source - IGDB
      </div>
    </div>
  </div>
{/if}
