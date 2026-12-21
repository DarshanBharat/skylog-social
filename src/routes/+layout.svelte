<script lang="ts">
  import './layout.css';
  import { auth } from '$lib/atproto/auth.svelte';
  import { page, navigating } from '$app/state';
  import Skeletons from '$lib/components/Skeletons.svelte';
  import { goto } from '$app/navigation';
  import type { Game } from '$lib/igdb/types';
  import { toast } from '$lib/toast.svelte';
  import { fade, slide, fly } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import { onDestroy, onMount } from 'svelte';
  import { readCachedValue, writeCachedValue } from '$lib/browser/cache';
  import { resolveAvatar } from '$lib/avatar';
  import { isPrimaryAdminHandle } from '$lib/admin';
  import { getGameHref } from '$lib/games';
  import { getCanonicalSiteOrigin } from '$lib/siteLinks';
  import { env } from '$env/dynamic/public';

  const socialPreviewImage = `${getCanonicalSiteOrigin()}/brand/skylog-social-preview-v1.png`;
  const canonicalUrl = $derived(`${getCanonicalSiteOrigin()}${page.url.pathname}`);
  const analyticsDomains = env.PUBLIC_UMAMI_DOMAINS || 'skylog.social,www.skylog.social';
  const analyticsEnabled = $derived(Boolean(
    env.PUBLIC_UMAMI_WEBSITE_ID && env.PUBLIC_UMAMI_SCRIPT_URL &&
    analyticsDomains.split(',').map((domain) => domain.trim()).includes(page.url.hostname)
  ));

  let { children } = $props();
  let searchVal = $state('');
  let suggestions = $state<Game[]>([]);
  let showSuggestions = $state(false);
  let focusedIndex = $state(-1);
  let isMobileSearchOpen = $state(false);
  let searchTimeout: any = null;
  let suggestionAbortController: AbortController | null = null;
  let desktopSearchRoot = $state<HTMLFormElement | null>(null);
  let mobileSearchRoot = $state<HTMLElement | null>(null);
  const desktopSuggestionListId = 'desktop-global-game-search-suggestions';
  const mobileSuggestionListId = 'mobile-global-game-search-suggestions';

  onMount(() => {
    const handleDocumentPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;

      const isInsideDesktopSearch = desktopSearchRoot?.contains(target);
      const isInsideMobileSearch = mobileSearchRoot?.contains(target);

      if (!isInsideDesktopSearch && !isInsideMobileSearch) {
        closeSuggestions();
      }
    };

    document.addEventListener('pointerdown', handleDocumentPointerDown, true);

    void document.fonts.load('24px "Material Symbols Outlined"').then((fonts) => {
      if (!fonts.length) document.documentElement.classList.add('icons-unavailable');
    }).catch(() => document.documentElement.classList.add('icons-unavailable'));

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .getRegistrations()
        .then((registrations) => Promise.all(registrations.map((registration) => registration.unregister())))
        .catch((err) => {
          console.warn('skylog service worker cleanup failed:', err);
        });
    }

    if ('caches' in window) {
      caches
        .keys()
        .then((keys) =>
          Promise.all(
            keys
              .filter((key) => key.startsWith('skylog-'))
              .map((key) => caches.delete(key))
          )
        )
        .catch((err) => {
          console.warn('skylog cache cleanup failed:', err);
        });
    }

    return () => {
      document.removeEventListener('pointerdown', handleDocumentPointerDown, true);
    };
  });

  function executeSearch(e?: SubmitEvent) {
    if (e) e.preventDefault();
    if (!searchVal.trim()) return;
    const url = `/games/search?q=${encodeURIComponent(searchVal.trim())}`;
    closeSuggestions();
    searchVal = '';
    goto(url);
  }

  function closeSuggestions() {
    showSuggestions = false;
    focusedIndex = -1;
  }

  function closeSearchExperience() {
    closeSuggestions();
    isMobileSearchOpen = false;
  }

  async function fetchSuggestions(query: string) {
    if (query.trim().length < 2) {
      suggestions = [];
      closeSuggestions();
      return;
    }

    const cacheKey = `skylog_search_suggestions_v2_${query.trim().toLowerCase()}`;
    const cached = readCachedValue<Game[]>(cacheKey);
    if (cached) {
      suggestions = cached;
      showSuggestions = cached.length > 0;
    }

    suggestionAbortController?.abort();
    suggestionAbortController = new AbortController();

    try {
      const res = await fetch(`/api/igdb/search?q=${encodeURIComponent(query)}&limit=5`, {
        signal: suggestionAbortController.signal
      });
      if (res.ok) {
        suggestions = await res.json();
        showSuggestions = suggestions.length > 0;
        writeCachedValue(cacheKey, suggestions, 1000 * 60 * 30);
      } else {
        suggestions = [];
      }
    } catch (err) {
      if ((err as Error).name === 'AbortError') return;
      suggestions = [];
    }
  }

  function handleInput(e: Event) {
    const target = e.target as HTMLInputElement;
    searchVal = target.value;
    clearTimeout(searchTimeout);
    searchTimeout = setTimeout(() => {
      fetchSuggestions(searchVal);
    }, 250);
  }

  function handleKeyDown(e: KeyboardEvent) {
    if (!showSuggestions || suggestions.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      focusedIndex = (focusedIndex + 1) % suggestions.length;
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      focusedIndex = (focusedIndex - 1 + suggestions.length) % suggestions.length;
    } else if (e.key === 'Enter') {
      if (focusedIndex >= 0 && focusedIndex < suggestions.length) {
        e.preventDefault();
        navigateToGame(suggestions[focusedIndex]);
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      closeSuggestions();
    }
  }

  function navigateToGame(game: Game) {
    goto(getGameHref(game));
    searchVal = '';
    closeSearchExperience();
  }

  function handleLogout() {
    auth.logout();
    goto('/');
  }

  onDestroy(() => {
    clearTimeout(searchTimeout);
    suggestionAbortController?.abort();
  });

  // Derive links based on auth state
  const navLinks = $derived([
    { href: '/', label: 'Feed', icon: 'rss_feed', match: () => page.url.pathname === '/' },
    ...(isPrimaryAdminHandle(auth.user?.handle)
      ? [{ href: '/admin', label: 'Admin', icon: 'admin_panel_settings', match: () => page.url.pathname.startsWith('/admin') }]
      : []),
    { href: '/games/search', label: 'Games', icon: 'sports_esports', match: () => page.url.pathname.startsWith('/games') },
    { href: '/groups', label: 'Groups', icon: 'chat_bubble', match: () => page.url.pathname.startsWith('/groups') }
  ]);

  const footerLinks = $derived([
    { href: '/about', label: 'About' },
    { href: '/faq', label: 'FAQ' },
    { href: '/privacy', label: 'Privacy Policy' }
  ]);

  const isGroupsPage = $derived(page.url.pathname.startsWith('/groups'));
</script>

<svelte:head>
  {#if analyticsEnabled}
    <script
      defer
      src={env.PUBLIC_UMAMI_SCRIPT_URL}
      data-website-id={env.PUBLIC_UMAMI_WEBSITE_ID}
      data-domains={analyticsDomains}
      data-exclude-search="true"
      data-exclude-hash="true"
      data-do-not-track="true"
      data-performance="true"
    ></script>
  {/if}
  <link rel="icon" type="image/x-icon" sizes="any" href="/favicon.ico?v=skylog-blue-1" />
  <link rel="icon" type="image/svg+xml" sizes="any" href="/favicon.svg?v=skylog-blue-1" />
  <link rel="icon" type="image/png" sizes="32x32" href="/icons/icon-32.png?v=skylog-blue-1" />
  <link rel="icon" type="image/png" sizes="16x16" href="/icons/icon-16.png?v=skylog-blue-1" />
  <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png?v=skylog-blue-1" />
  <link rel="manifest" href="/manifest.webmanifest?v=skylog-blue-1" />
  <meta name="theme-color" content="#f2f2f4" />
  <title>skylog — Decentralized Game Tracking & Reviews</title>
  <meta property="og:site_name" content="skylog" />
  <meta property="og:type" content="website" />
  <meta property="og:url" content={canonicalUrl} />
  <meta property="og:image" content={socialPreviewImage} />
  <meta property="og:image:secure_url" content={socialPreviewImage} />
  <meta property="og:image:type" content="image/png" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:image:alt" content="Skylog logo" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:image" content={socialPreviewImage} />
  <meta name="twitter:image:alt" content="Skylog logo" />
  <link href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=swap" rel="stylesheet"/>
</svelte:head>

<div class="app-shell min-h-[100dvh] min-w-0 flex flex-col antialiased relative z-0">
  {#if navigating.to}
    <div class="theme-loading-line" transition:fade={{ duration: 150 }}></div>
  {/if}

  <a
    href="#main-content"
    class="sr-only focus:not-sr-only fixed left-4 top-4 z-[80] rounded-lg px-4 py-2 text-[13px] font-medium shadow-lg"
    style="background: var(--color-base-surface); color: var(--color-text-primary); border: 1px solid var(--color-border);"
  >
    Skip to content
  </a>

  <!-- ── Mobile Header ── -->
  <header
    class="lg:hidden fixed inset-x-0 top-0 z-40 w-full flex items-center justify-between px-4 sm:px-5 pt-[env(safe-area-inset-top)] h-[calc(4rem+env(safe-area-inset-top))]"
    style="background: rgba(255,255,255,0.95); backdrop-filter: blur(20px) saturate(160%); border-bottom: 1px solid var(--color-border); box-shadow: var(--shadow-xs);"
  >
    <a href="/" class="flex shrink-0 items-center" aria-label="Skylog home">
      <img src="/brand/skylog-logo.png" alt="Skylog" class="h-auto w-[7.5rem] object-contain -skew-y-[8deg]" />
    </a>
    <div class="flex items-center gap-1.5">
      <button
        onclick={() => {
          isMobileSearchOpen = !isMobileSearchOpen;
          if (!isMobileSearchOpen) closeSuggestions();
        }}
        class="tap-target flex items-center justify-center rounded-lg transition-colors"
        style="color: var(--color-text-secondary);"
        title="Search"
        aria-label="Search"
        aria-expanded={isMobileSearchOpen}
      >
        <span class="material-symbols-outlined text-[22px]">{isMobileSearchOpen ? 'close' : 'search'}</span>
      </button>
      {#if auth.user}
        <a
          href="/profile/{auth.user.handle}"
          class="flex h-9 w-9 items-center justify-center rounded-full transition-all hover:opacity-80"
          title="Profile"
          aria-label="Profile"
        >
          <img
            src={resolveAvatar(auth.user.avatar, auth.user.displayName, auth.user.handle)}
            alt="User avatar"
            class="h-8 w-8 rounded-full object-cover"
            style="box-shadow: 0 0 0 2px var(--color-border);"
          />
        </a>
        <button
          onclick={handleLogout}
          class="tap-target flex items-center justify-center rounded-lg p-2 transition-colors"
          style="color: var(--color-text-tertiary);"
          title="Logout"
          aria-label="Logout"
        >
          <span class="material-symbols-outlined text-[20px]">logout</span>
        </button>
      {:else}
        <a
          href="/login"
          class="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] font-semibold"
          style="background: var(--color-accent); color: #fff;"
        >
          Try Skylog
        </a>
      {/if}
    </div>
  </header>

  <!-- ── Mobile Search Drawer ── -->
  {#if isMobileSearchOpen}
    <section
      bind:this={mobileSearchRoot}
      class="lg:hidden fixed inset-x-0 top-[calc(4rem+env(safe-area-inset-top))] z-40 px-3 py-3"
      style="background: rgba(255,255,255,0.97); backdrop-filter: blur(20px); border-bottom: 1px solid var(--color-border);"
      transition:slide={{ duration: 160 }}
    >
      {#if showSuggestions}
        <button
          type="button"
          class="fixed inset-0 z-30 lg:hidden w-full h-full bg-transparent border-0 p-0 cursor-default"
          onclick={closeSuggestions}
          aria-label="Close suggestions"
        ></button>
      {/if}

      <form onsubmit={executeSearch} class="relative z-40 w-full">
        <span class="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-[18px]" style="color: var(--color-text-tertiary);">search</span>
        <input
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={showSuggestions && suggestions.length > 0}
          aria-controls={mobileSuggestionListId}
          aria-activedescendant={focusedIndex >= 0 ? `${mobileSuggestionListId}-${focusedIndex}` : undefined}
          placeholder="Search games..."
          value={searchVal}
          oninput={handleInput}
          onkeydown={handleKeyDown}
          onfocus={() => { if (suggestions.length > 0) showSuggestions = true; }}
          class="glass-input w-full rounded-xl py-2.5 pl-10 pr-4"
          style="font-size: 16px; font-family: var(--font-sans);"
        />

        {#if showSuggestions && suggestions.length > 0}
          <div id={mobileSuggestionListId} role="listbox" class="surface-card absolute left-0 right-0 top-full mt-2 z-50 overflow-hidden">
            <div class="flex max-h-72 flex-col overflow-y-auto py-1">
              {#each suggestions as g, index (g.id)}
                <button
                  id={`${mobileSuggestionListId}-${index}`}
                  role="option"
                  aria-selected={index === focusedIndex}
                  type="button"
                  onclick={() => navigateToGame(g)}
                  onmouseenter={() => focusedIndex = index}
                  class="flex items-center gap-3 px-3 py-2.5 text-left transition-colors w-full"
                  style="{index === focusedIndex ? 'background: var(--color-accent-subtle);' : ''}"
                >
                  <div class="h-10 w-7 flex-shrink-0 overflow-hidden rounded-md" style="background: var(--color-base-raised);">
                    {#if g.coverUrl}
                      <img src={g.coverUrl} alt={g.title} class="h-full w-full object-cover" />
                    {:else}
                      <div class="flex h-full w-full items-center justify-center">
                        <span class="material-symbols-outlined text-[12px]" style="color: var(--color-text-tertiary);">image</span>
                      </div>
                    {/if}
                  </div>
                  <div class="min-w-0 flex-grow text-left">
                    <div class="truncate text-[14px] font-medium" style="color: var(--color-text-primary); font-family: var(--font-sans);">{g.title}</div>
                    <div class="mt-0.5 text-[12px]" style="color: var(--color-text-tertiary); font-family: var(--font-sans);">
                      {#if g.releaseYear}{g.releaseYear}{:else}TBA{/if}
                      {#if g.genres && g.genres.length > 0} · {g.genres[0]}{/if}
                    </div>
                  </div>
                </button>
              {/each}
            </div>
          </div>
        {/if}
      </form>
    </section>
  {/if}

  <!-- ── Desktop Header ── -->
  <header
    class="hidden lg:block fixed inset-x-0 top-0 z-40"
    style="background: rgba(255,255,255,0.95); backdrop-filter: blur(24px) saturate(160%); border-bottom: 1px solid var(--color-border); box-shadow: var(--shadow-xs);"
  >
    <div class="mx-auto flex w-full max-w-[1600px] items-center gap-6 px-6 py-2.5 xl:gap-8 xl:px-8">
      <!-- Logo -->
      <a href="/" class="flex shrink-0 items-center" aria-label="Skylog home">
        <img src="/brand/skylog-logo.png" alt="Skylog" class="h-auto w-[8.75rem] object-contain -skew-y-[8deg]" />
      </a>

      <!-- Nav links -->
      <nav class="flex min-w-0 flex-1 items-center justify-center gap-1.5 overflow-x-auto hide-scrollbar">
        {#each navLinks as link}
          {@const active = link.match()}
          <a
            href={link.href}
            data-sveltekit-preload-data={link.href === '/admin' ? 'off' : undefined}
            aria-current={active ? 'page' : undefined}
            class="flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-[14px] font-medium transition-all"
            style="{active ? 'background: var(--color-accent-subtle); color: var(--color-accent);' : 'color: var(--color-text-secondary);'}"
          >
            <span class="material-symbols-outlined text-[19px]" style="font-variation-settings: 'FILL' {active ? '1' : '0'};">
              {link.icon}
            </span>
            <span>{link.label}</span>
          </a>
        {/each}
      </nav>

      <!-- Suggestions backdrop -->
      {#if showSuggestions}
        <button
          type="button"
          class="fixed inset-0 z-30 w-full h-full bg-transparent border-0 p-0 cursor-default"
          onclick={closeSuggestions}
          aria-label="Close suggestions"
        ></button>
      {/if}

      <!-- Right: Search + User -->
      <div class="flex shrink-0 items-center gap-3">
        <form bind:this={desktopSearchRoot} onsubmit={executeSearch} class="relative z-40 w-[18rem] lg:w-[21rem]">
          <span class="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[17px]" style="color: var(--color-text-tertiary);">search</span>
          <input
            type="text"
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={showSuggestions && suggestions.length > 0}
            aria-controls={desktopSuggestionListId}
            aria-activedescendant={focusedIndex >= 0 ? `${desktopSuggestionListId}-${focusedIndex}` : undefined}
            placeholder="Search games, logs…"
            value={searchVal}
            oninput={handleInput}
            onkeydown={handleKeyDown}
            onfocus={() => { if (suggestions.length > 0) showSuggestions = true; }}
            class="glass-input w-full rounded-full py-2 pl-9 pr-4"
            style="font-size: 14px; font-family: var(--font-sans);"
          />

          {#if showSuggestions && suggestions.length > 0}
            <div id={desktopSuggestionListId} role="listbox" class="surface-card absolute right-0 top-full mt-2 z-50 w-[24rem] max-w-[calc(100vw-2rem)] overflow-hidden">
              <div class="flex max-h-72 flex-col overflow-y-auto py-1">
                {#each suggestions as g, index (g.id)}
                  <button
                    id={`${desktopSuggestionListId}-${index}`}
                    role="option"
                    aria-selected={index === focusedIndex}
                    type="button"
                    onclick={() => navigateToGame(g)}
                    onmouseenter={() => focusedIndex = index}
                    class="flex items-center gap-3 px-3 py-2.5 text-left transition-colors w-full"
                    style="{index === focusedIndex ? 'background: var(--color-accent-subtle);' : ''}"
                  >
                    <div class="h-10 w-7 flex-shrink-0 overflow-hidden rounded-md" style="background: var(--color-base-raised);">
                      {#if g.coverUrl}
                        <img src={g.coverUrl} alt={g.title} class="h-full w-full object-cover" />
                      {:else}
                        <div class="flex h-full w-full items-center justify-center">
                          <span class="material-symbols-outlined text-[12px]" style="color: var(--color-text-tertiary);">image</span>
                        </div>
                      {/if}
                    </div>
                    <div class="min-w-0 flex-grow text-left">
                      <div class="truncate text-[14px] font-medium" style="color: var(--color-text-primary); font-family: var(--font-sans);">{g.title}</div>
                      <div class="mt-0.5 text-[12px]" style="color: var(--color-text-tertiary); font-family: var(--font-sans);">
                        {#if g.releaseYear}{g.releaseYear}{:else}TBA{/if}
                        {#if g.genres && g.genres.length > 0} · {g.genres[0]}{/if}
                      </div>
                    </div>
                  </button>
                {/each}
              </div>
            </div>
          {/if}
        </form>

        {#if auth.user}
          <div class="h-5 w-px" style="background: var(--color-border);"></div>
          <a
            href="/profile/{auth.user.handle}"
            class="flex items-center justify-center rounded-full transition-all hover:opacity-80"
            title="Profile"
            aria-label="Profile"
          >
            <img
              src={resolveAvatar(auth.user.avatar, auth.user.displayName, auth.user.handle)}
              alt={auth.user.handle}
              class="h-8 w-8 rounded-full object-cover"
              style="box-shadow: 0 0 0 2px var(--color-border);"
            />
          </a>
          <button
            onclick={handleLogout}
            class="flex h-9 w-9 items-center justify-center rounded-lg transition-colors"
            style="color: var(--color-text-tertiary);"
            title="Logout"
            aria-label="Logout"
          >
            <span class="material-symbols-outlined text-[19px]">logout</span>
          </button>
        {:else}
          <a
            href="/login"
            class="flex items-center rounded-lg px-4 py-2 text-[14px] font-semibold"
            style="background: var(--color-accent); color: #fff; box-shadow: var(--shadow-xs);"
          >
            Try Skylog
          </a>
        {/if}
      </div>
    </div>
  </header>

  <!-- ── Page body ── -->
  <div class="flex-grow flex flex-col w-full">
    <main
      id="main-content"
      class="mx-auto flex w-full min-w-0 flex-grow flex-col pt-[calc(4.5rem+env(safe-area-inset-top))] pb-[calc(5rem+env(safe-area-inset-bottom))] sm:px-4 lg:pt-[3.75rem] lg:pb-10 {isGroupsPage ? 'max-w-none px-2 lg:px-4 xl:px-6' : 'max-w-[1460px] px-3 lg:px-8'}"
    >
      {#key page.url.pathname + page.url.search}
        <div in:fly={{ y: 15, duration: 400, opacity: 0, easing: cubicOut }} out:fade={{ duration: 150 }}>
          {#if navigating.to}
            <Skeletons routeId={navigating.to.route?.id ?? ''} />
          {:else}
            {@render children()}
          {/if}
        </div>
      {/key}
    </main>

    <footer class="mx-auto w-full max-w-[1460px] px-3 pb-[calc(6.25rem+env(safe-area-inset-bottom))] sm:px-4 lg:px-8 lg:pb-10">
      <div class="pt-6" style="border-top: 1px solid var(--color-border);">
        <div class="flex flex-col items-center gap-2 text-center md:flex-row md:justify-between md:text-left">
          <div class="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 md:justify-start">
            <span class="text-[14px] font-semibold" style="color: var(--color-text-primary); font-family: var(--font-sans);">skylog.social</span>
            <span class="text-[13px]" style="color: var(--color-text-tertiary);">&copy; 2026</span>
          </div>
          <nav class="flex flex-wrap items-center justify-center gap-x-2 text-[13px] md:justify-end md:gap-x-5" aria-label="Footer navigation">
            {#each footerLinks as link}
              <a href={link.href} class="inline-flex min-h-11 items-center justify-center rounded-lg px-2 transition-colors md:min-h-0 md:px-0" style="color: var(--color-text-secondary);">{link.label}</a>
            {/each}
          </nav>
        </div>
      </div>
    </footer>
  </div>

  <!-- ── Mobile Bottom Nav ── -->
  <nav
    class="lg:hidden fixed inset-x-0 bottom-0 z-50 flex h-[calc(4.75rem+env(safe-area-inset-bottom))] items-center justify-around px-2 pb-[env(safe-area-inset-bottom)]"
    style="background: rgba(255,255,255,0.96); backdrop-filter: blur(20px) saturate(160%); border-top: 1px solid var(--color-border);"
  >
    {#each navLinks as link}
      {@const active = link.match()}
      <a
        href={link.href}
        aria-label={link.label}
        aria-current={active ? 'page' : undefined}
        class="flex min-h-14 min-w-[4rem] flex-col items-center justify-center gap-1 rounded-xl text-center transition-all"
        style="{active ? 'color: var(--color-accent);' : 'color: var(--color-text-tertiary);'}"
      >
        <span class="material-symbols-outlined text-[24px]" style="font-variation-settings: 'FILL' {active ? '1' : '0'};">
          {link.icon}
        </span>
        <span class="block text-[10px] font-medium leading-[1.2]" style="font-family: var(--font-sans);">{link.label}</span>
      </a>
    {/each}
  </nav>

  <!-- ── Toast (Dynamic Island Style) ── -->
  {#if toast.current}
    <div
      transition:fly={{ y: -30, duration: 400, opacity: 0, easing: cubicOut }}
      class="fixed top-6 left-1/2 -translate-x-1/2 z-[100] flex items-center gap-3 px-5 py-2.5 rounded-full pointer-events-auto"
      style="
        background: rgba(255,255,255,0.85);
        backdrop-filter: blur(16px) saturate(180%);
        box-shadow: var(--shadow-md);
        border: 1px solid {toast.current.type === 'success' ? 'rgba(22,163,74,0.3)' : toast.current.type === 'error' ? 'rgba(193,59,59,0.3)' : 'var(--color-border)'};
        min-width: 280px;
        max-width: 90vw;
      "
    >
      <div class="flex items-center justify-center w-6 h-6 rounded-full shrink-0" style="background: {toast.current.type === 'success' ? 'rgba(22,163,74,0.15)' : toast.current.type === 'error' ? 'rgba(193,59,59,0.15)' : 'var(--color-base-sunken)'}">
        <span class="material-symbols-outlined text-[15px]"
          style="color: {toast.current.type === 'success' ? '#16a34a' : toast.current.type === 'error' ? '#c13b3b' : 'var(--color-text-secondary)'}; font-variation-settings: 'wght' 600;"
        >
          {toast.current.type === 'success' ? 'check' : toast.current.type === 'error' ? 'priority_high' : 'info'}
        </span>
      </div>
      <span class="text-[14px] font-semibold tracking-tight truncate flex-grow" style="color: var(--color-text-primary); font-family: var(--font-sans);">{toast.current.message}</span>
      <button onclick={() => toast.dismiss()} class="ml-1 flex items-center justify-center w-6 h-6 rounded-full transition-colors hover:bg-[var(--color-base-sunken)] shrink-0" style="color: var(--color-text-tertiary);">
        <span class="material-symbols-outlined text-[14px]" style="font-variation-settings: 'wght' 600;">close</span>
      </button>
    </div>
  {/if}
</div>
