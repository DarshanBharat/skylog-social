<script lang="ts">
  let { routeId = '' } = $props();
</script>

<div class="w-full space-y-8 ">
  {#if routeId === '/games/[id]'}
    <!-- GAME DETAILS PAGE SKELETON -->
    <div class="space-y-10">
      <!-- Skeleton Hero Banner -->
      <div class="bg-[var(--color-base-surface)] border-[var(--color-border)] shadow-sm relative flex min-h-0 items-start overflow-hidden rounded-lg p-4 sm:p-5 md:min-h-[30vh] md:items-end md:p-8">
        <div class="relative z-10 flex w-full flex-col gap-4 md:flex-row md:items-end md:gap-6">
          <div class="hidden w-28 flex-shrink-0 rounded-lg aspect-[2/3] shimmer-wrapper sm:block md:w-32"></div>
          <div class="flex min-w-0 flex-grow flex-col gap-4 md:flex-row md:items-end md:justify-between md:gap-6">
            <div class="min-w-0 flex-grow space-y-3">
              <div class="flex items-start gap-3">
                <div class="w-20 flex-shrink-0 rounded-lg aspect-[2/3] shimmer-wrapper sm:hidden"></div>
                <div class="min-w-0 flex-1 space-y-2">
                  <div class="h-6 w-44 rounded shimmer-wrapper sm:w-64 md:h-8"></div>
                  <div class="h-3 w-16 rounded shimmer-wrapper"></div>
                </div>
              </div>
              <div class="flex flex-wrap gap-2">
                {#each Array(5) as _}
                  <div class="h-6 w-20 rounded-lg shimmer-wrapper"></div>
                {/each}
              </div>
            </div>
            <div class="grid w-full grid-cols-2 gap-2 md:block md:w-48 md:space-y-3">
              <div class="h-10 rounded-lg shimmer-wrapper"></div>
              <div class="h-10 rounded-lg shimmer-wrapper"></div>
            </div>
          </div>
        </div>
      </div>

      <!-- Skeleton Columns -->
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div class="lg:col-span-2 space-y-6">
          <div class="space-y-4">
            <div class="h-6 w-40 shimmer-wrapper rounded"></div>
            <div class="space-y-2">
              <div class="h-4 w-full shimmer-wrapper rounded"></div>
              <div class="h-4 w-full shimmer-wrapper rounded"></div>
              <div class="h-4 w-3/4 shimmer-wrapper rounded"></div>
            </div>
          </div>
          <div class="hidden h-36 bg-[var(--color-base-surface)] border-[var(--color-border)] shadow-sm rounded-lg p-4 space-y-3 lg:block">
            <div class="h-4 w-32 shimmer-wrapper rounded"></div>
            <div class="grid grid-cols-3 gap-4">
              <div class="h-10 shimmer-wrapper rounded"></div>
              <div class="h-10 shimmer-wrapper rounded"></div>
              <div class="h-10 shimmer-wrapper rounded"></div>
            </div>
          </div>
        </div>
        <div class="space-y-6">
          <div class="h-6 w-32 shimmer-wrapper rounded"></div>
          <div class="bg-[var(--color-base-surface)] border-[var(--color-border)] shadow-sm rounded-lg p-5 space-y-3">
            <div class="grid grid-cols-3 gap-2">
              <div class="h-16 shimmer-wrapper rounded"></div>
              <div class="h-16 shimmer-wrapper rounded"></div>
              <div class="h-16 shimmer-wrapper rounded"></div>
            </div>
          </div>
          <div class="h-28 bg-[var(--color-base-surface)] border-[var(--color-border)] shadow-sm rounded-lg"></div>
        </div>
        <div class="space-y-4 lg:hidden">
          <div class="h-5 w-40 shimmer-wrapper rounded"></div>
          <div class="flex gap-4 overflow-hidden">
            <div class="h-28 w-[min(78vw,18rem)] shrink-0 shimmer-wrapper rounded-lg"></div>
            <div class="h-28 w-[min(78vw,18rem)] shrink-0 shimmer-wrapper rounded-lg"></div>
          </div>
        </div>
      </div>
    </div>

  {:else if routeId === '/profile/[handle]'}
    <!-- PROFILE PAGE SKELETON -->
    <div class="space-y-10">
      <!-- Profile Header Skeleton -->
      <div class="flex flex-col md:flex-row items-center md:items-start gap-6 pb-8 border-b border-[var(--color-border)]">
        <!-- Avatar -->
        <div class="w-20 h-20 rounded-full shimmer-wrapper flex-shrink-0"></div>
        <!-- Details -->
        <div class="flex-grow space-y-4 text-center md:text-left w-full">
          <div class="space-y-2">
            <div class="h-8 w-48 shimmer-wrapper rounded mx-auto md:mx-0"></div>
            <div class="h-4 w-28 shimmer-wrapper rounded mx-auto md:mx-0"></div>
          </div>
          <div class="h-4 w-96 shimmer-wrapper rounded mx-auto md:mx-0"></div>
          <div class="flex items-center justify-center md:justify-start gap-4">
            <div class="h-4 w-20 shimmer-wrapper rounded"></div>
            <div class="h-4 w-20 shimmer-wrapper rounded"></div>
          </div>
        </div>
        <!-- Actions -->
        <div class="flex gap-2">
          <div class="h-8 w-24 shimmer-wrapper rounded"></div>
          <div class="h-8 w-24 shimmer-wrapper rounded"></div>
        </div>
      </div>

      <!-- Stats Grid -->
      <div class="grid grid-cols-2 gap-3 md:grid-cols-5">
        {#each Array(5) as _}
          <div class="bg-[var(--color-base-surface)] border-[var(--color-border)] shadow-sm rounded-lg p-3 space-y-2">
            <div class="h-6 w-12 shimmer-wrapper rounded"></div>
            <div class="h-3 w-20 shimmer-wrapper rounded"></div>
          </div>
        {/each}
      </div>

      <!-- Tabs header -->
      <div class="-mx-3 flex gap-2 overflow-hidden border-y border-[var(--color-border)] bg-[var(--color-base-surface)] border-[var(--color-border)]/75 px-3 py-2 sm:mx-0 sm:border-b sm:border-t-0 sm:bg-transparent sm:px-0 sm:py-0">
        {#each Array(5) as _}
          <div class="h-9 w-28 shrink-0 rounded-full shimmer-wrapper sm:h-7 sm:w-20 sm:rounded"></div>
        {/each}
      </div>

      <!-- Library grid -->
      <div class="grid grid-cols-[repeat(auto-fit,minmax(8.5rem,1fr))] gap-4 sm:gap-6">
        {#each Array(10) as _}
          <div class="space-y-2">
            <div class="aspect-[2/3] shimmer-wrapper rounded-lg"></div>
            <div class="h-4 w-3/4 shimmer-wrapper rounded"></div>
            <div class="h-3 w-1/2 shimmer-wrapper rounded"></div>
          </div>
        {/each}
      </div>
    </div>

  {:else if routeId === '/groups'}
    <!-- LOBBIES & CHATS SKELETON -->
    <div class="space-y-8">
      <div class="bg-[var(--color-base-surface)] border-[var(--color-border)] shadow-sm rounded-[1.35rem] p-5 sm:p-6 lg:p-7">
        <div class="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(22rem,26rem)] lg:items-center">
          <div class="space-y-3">
            <div class="h-7 w-72 max-w-full shimmer-wrapper rounded"></div>
            <div class="h-4 w-96 max-w-full shimmer-wrapper rounded"></div>
          </div>
          <div class="space-y-3">
            <div class="grid grid-cols-3 gap-2">
              <div class="h-12 shimmer-wrapper rounded-lg"></div>
              <div class="h-12 shimmer-wrapper rounded-lg"></div>
              <div class="h-12 shimmer-wrapper rounded-lg"></div>
            </div>
            <div class="h-12 rounded-full shimmer-wrapper"></div>
          </div>
        </div>
      </div>
      <div class="grid grid-cols-1 gap-8 border-t border-[var(--color-border)] pt-5 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
        <div class="space-y-4">
          <div class="flex justify-between gap-4">
            <div class="space-y-2">
              <div class="h-3 w-24 shimmer-wrapper rounded"></div>
              <div class="h-6 w-48 shimmer-wrapper rounded"></div>
            </div>
            <div class="h-7 w-28 shimmer-wrapper rounded-full"></div>
          </div>
          <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
            {#each Array(4) as _}
              <div class="rounded-[1rem] border border-[var(--color-border)] shimmer-wrapper p-3 min-[460px]:flex min-[460px]:gap-4">
                <div class="mb-3 h-24 w-16 shrink-0 rounded-lg shimmer-wrapper min-[460px]:mb-0"></div>
                <div class="flex-1 space-y-3">
                  <div class="h-4 w-3/4 shimmer-wrapper rounded"></div>
                  <div class="h-3 w-full shimmer-wrapper rounded"></div>
                  <div class="h-2 w-full shimmer-wrapper rounded-full"></div>
                  <div class="h-8 w-full shimmer-wrapper rounded-full"></div>
                </div>
              </div>
            {/each}
          </div>
        </div>
        <div class="space-y-4">
          <div class="h-6 w-48 shimmer-wrapper rounded"></div>
          <div class="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-2 2xl:grid-cols-3">
            {#each Array(6) as _}
              <div class="rounded-[1rem] border border-[var(--color-border)] bg-[var(--color-base-surface)] border-[var(--color-border)]">
                <div class="aspect-[2/3] shimmer-wrapper rounded-t-[1rem]"></div>
                <div class="space-y-2 p-3">
                  <div class="h-4 w-full shimmer-wrapper rounded"></div>
                  <div class="h-3 w-1/2 shimmer-wrapper rounded"></div>
                  <div class="h-5 w-full shimmer-wrapper rounded-full"></div>
                </div>
              </div>
            {/each}
          </div>
        </div>
      </div>
    </div>

  {:else if routeId === '/companies/[name]'}
    <!-- COMPANY CATALOGUE SKELETON -->
    <div class="space-y-8">
      <!-- Header block -->
      <div class="rounded-lg border border-[var(--color-border)] bg-[var(--color-base-surface)] border-[var(--color-border)] p-6 md:p-8">
        <div class="flex flex-col gap-6 md:flex-row md:items-start md:justify-between">
          <div class="flex items-start gap-4 md:gap-5 min-w-0">
            <div class="h-16 w-16 md:h-20 md:w-20 rounded-md shimmer-wrapper flex-shrink-0"></div>
            <div class="space-y-3">
              <div class="h-4 w-24 shimmer-wrapper rounded-full"></div>
              <div class="h-8 w-64 shimmer-wrapper rounded"></div>
              <div class="h-4 w-96 shimmer-wrapper rounded"></div>
            </div>
          </div>
          <div class="grid grid-cols-2 gap-3 md:grid-cols-4 w-full md:w-auto">
            {#each Array(4) as _}
              <div class="shimmer-wrapper border border-[var(--color-border)] rounded-lg p-3 space-y-2">
                <div class="h-3 w-16 shimmer-wrapper rounded"></div>
                <div class="h-6 w-12 shimmer-wrapper rounded"></div>
              </div>
            {/each}
          </div>
        </div>
      </div>

      <!-- Content columns -->
      <div class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div class="space-y-4">
          <div class="h-6 w-48 shimmer-wrapper rounded"></div>
          <div class="grid grid-cols-[repeat(auto-fit,minmax(8.5rem,1fr))] gap-4 sm:gap-6">
            {#each Array(8) as _}
              <div class="space-y-2">
                <div class="aspect-[2/3] shimmer-wrapper rounded-lg"></div>
                <div class="h-4 w-3/4 shimmer-wrapper rounded"></div>
                <div class="h-3 w-1/2 shimmer-wrapper rounded"></div>
              </div>
            {/each}
          </div>
        </div>
        <aside class="space-y-4">
          <div class="bg-[var(--color-base-surface)] border-[var(--color-border)] shadow-sm rounded-lg p-5 space-y-3">
            <div class="h-4 w-24 shimmer-wrapper rounded"></div>
            <div class="flex flex-wrap gap-2">
              {#each Array(5) as _}
                <div class="h-6 w-16 shimmer-wrapper rounded-full"></div>
              {/each}
            </div>
          </div>
        </aside>
      </div>
    </div>

  {:else if routeId === '/games/search'}
    <!-- GAMES SEARCH PAGE SKELETON -->
    <div class="space-y-6">
      <div class="space-y-2">
        <div class="h-8 w-48 shimmer-wrapper rounded"></div>
        <div class="h-4 w-96 shimmer-wrapper rounded"></div>
      </div>
      <div class="bg-[var(--color-base-surface)] border-[var(--color-border)] shadow-sm rounded-lg p-2.5 space-y-2.5 sm:p-4 sm:space-y-4">
        <div class="h-9 shimmer-wrapper border border-[var(--color-border)] rounded-lg"></div>
        <div class="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <div class="h-8 shimmer-wrapper border border-[var(--color-border)] rounded-lg"></div>
          <div class="h-8 shimmer-wrapper border border-[var(--color-border)] rounded-lg"></div>
          <div class="col-span-2 h-8 shimmer-wrapper border border-[var(--color-border)] rounded-lg sm:col-span-1"></div>
        </div>
        <div class="grid grid-cols-2 gap-2 sm:flex sm:justify-between">
          <div class="h-8 shimmer-wrapper border border-[var(--color-border)] rounded-lg sm:w-24"></div>
          <div class="h-8 shimmer-wrapper border border-[var(--color-border)] rounded-lg sm:w-24"></div>
          <div class="col-span-2 flex gap-2 sm:col-span-1">
            <div class="h-8 flex-1 shimmer-wrapper border border-[var(--color-border)] rounded-lg sm:w-28"></div>
            <div class="h-8 flex-1 shimmer-wrapper border border-[var(--color-border)] rounded-lg sm:w-28"></div>
          </div>
        </div>
      </div>

      <!-- Multiple Browse Lanes -->
      {#each Array(2) as _}
        <div class="space-y-4">
          <div class="h-6 w-48 shimmer-wrapper rounded"></div>
          <div class="flex gap-5 overflow-x-hidden pb-3">
            {#each Array(6) as _}
              <div class="min-w-[11.5rem] space-y-2">
                <div class="aspect-[2/3] shimmer-wrapper rounded-lg"></div>
                <div class="h-4 w-3/4 shimmer-wrapper rounded"></div>
                <div class="h-3 w-1/2 shimmer-wrapper rounded"></div>
              </div>
            {/each}
          </div>
        </div>
      {/each}
    </div>

  {:else if routeId === '/profile/[handle]/entry/[uri]'}
    <!-- LOG DETAILS SKELETON -->
    <div class="max-w-5xl mx-auto space-y-6">
      <div class="space-y-2 border-b border-[var(--color-border)] pb-4">
        <div class="h-4 w-16 shimmer-wrapper rounded"></div>
        <div class="h-6 w-48 shimmer-wrapper rounded"></div>
      </div>
      <div class="h-16 bg-[var(--color-base-surface)] border border-[var(--color-border)] rounded-lg"></div>
      <!-- FeedItem Skeleton -->
      <div class="py-8 border-t border-[var(--color-border)] flex flex-col gap-5 sm:flex-row sm:gap-6 bg-[var(--color-base-surface)] border-[var(--color-border)] p-4 rounded-lg">
        <div class="w-24 sm:w-28 flex-shrink-0 poster-aspect shimmer-wrapper rounded-lg"></div>
        <div class="flex-grow space-y-4">
          <div class="flex justify-between items-center">
            <div class="h-4 w-32 shimmer-wrapper rounded-md"></div>
            <div class="h-4 w-16 shimmer-wrapper rounded-md"></div>
          </div>
          <div class="h-3 w-40 shimmer-wrapper rounded-md"></div>
          <div class="h-20 w-full shimmer-wrapper rounded-md"></div>
        </div>
      </div>
    </div>

  {:else if routeId === '/admin'}
    <!-- ADMIN SKELETON -->
    <div class="space-y-8">
      <div class="h-8 w-48 shimmer-wrapper rounded"></div>
      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {#each Array(3) as _}
          <div class="bg-[var(--color-base-surface)] border-[var(--color-border)] shadow-sm rounded-lg p-5 space-y-3">
            <div class="h-5 w-32 shimmer-wrapper rounded"></div>
            <div class="h-10 shimmer-wrapper rounded"></div>
            <div class="h-10 shimmer-wrapper rounded"></div>
          </div>
        {/each}
      </div>
      <div class="bg-[var(--color-base-surface)] border-[var(--color-border)] shadow-sm rounded-lg p-5 space-y-4">
        <div class="h-6 w-40 shimmer-wrapper rounded"></div>
        <div class="space-y-3">
          {#each Array(4) as _}
            <div class="h-4 w-full shimmer-wrapper rounded"></div>
          {/each}
        </div>
      </div>
    </div>

  {:else}
    <!-- GENERIC FEED / FALLBACK SKELETON -->
    <div class="space-y-6">
      <div class="space-y-4">
        {#each Array(3) as _}
          <div class="py-8 border-t border-[var(--color-border)] flex flex-col gap-5 sm:flex-row sm:gap-6">
            <div class="w-24 sm:w-28 flex-shrink-0 poster-aspect shimmer-wrapper rounded-lg"></div>
            <div class="flex-grow space-y-4">
              <div class="flex justify-between items-center">
                <div class="h-4 w-32 shimmer-wrapper rounded-md"></div>
                <div class="h-4 w-16 shimmer-wrapper rounded-md"></div>
              </div>
              <div class="h-3 w-40 shimmer-wrapper rounded-md"></div>
              <div class="h-12 w-full shimmer-wrapper rounded-md"></div>
            </div>
          </div>
        {/each}
      </div>
    </div>
  {/if}
</div>

