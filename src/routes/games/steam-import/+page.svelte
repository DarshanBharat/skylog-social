<script lang="ts">
  import { onMount } from 'svelte';
  import { auth } from '$lib/atproto/auth.svelte';
  import { goto } from '$app/navigation';
  import { toast } from '$lib/toast.svelte';
  import GameCard from '$lib/components/GameCard.svelte';
  import { SKYLOG_COLLECTIONS } from '$lib/atproto/collections';
  import { registerManagedAtprotoRecord } from '$lib/atproto/managedRecords';
  import { page } from '$app/state';

  let isSearching = $state(false);
  let isImporting = $state(false);
  let importLogs = $state<string[]>([]);
  let errorMsg = $state('');
  
  let fetchedGames = $state<any[]>([]);
  let matchedGames = $state<any[]>([]);
  let selectedGames = $state<Record<string, boolean>>({});
  let importedSteamGameIds = $state(new Set<string>());

  let steamId = $state('');

  function normalizeGameId(id: unknown) {
    const value = String(id ?? '').trim();
    if (!value) return '';
    return value.startsWith('igdb-') || value.startsWith('rawg-') ? value : `igdb-${value}`;
  }

  function isAlreadyImported(game: any) {
    return importedSteamGameIds.has(normalizeGameId(game?.id));
  }

  function toggleGameSelection(game: any) {
    if (isAlreadyImported(game)) return;
    selectedGames[game.id] = !selectedGames[game.id];
  }

  onMount(async () => {
    await auth.restorePromise;

    if (!auth.user?.authenticated) {
      goto('/login');
      return;
    }

    await loadImportedSteamGames();

    // Retrieve steam_id from cookies
    const cookies = document.cookie.split(';').reduce((acc, cookie) => {
      const [key, value] = cookie.split('=').map(c => c.trim());
      acc[key] = value;
      return acc;
    }, {} as Record<string, string>);

    if (cookies.steam_id) {
      steamId = cookies.steam_id;
      // Auto-load games if steamId exists in cookies
      await loadGamesForSteamId(cookies.steam_id);
    }

    // Handle incoming URL errors or success query params from callback redirect
    const errorParam = page.url.searchParams.get('error');
    if (errorParam) {
      errorMsg = errorParam;
      toast.show('Steam authentication failed.', 'error');
    }
  });

  async function loadImportedSteamGames() {
    if (!auth.user?.did) return;

    try {
      const headers: Record<string, string> = {};
      if (auth.accessToken) headers['Authorization'] = `Bearer ${auth.accessToken}`;

      const res = await fetch(
        `/api/bsky/records?repo=${encodeURIComponent(auth.user.did)}&collection=${encodeURIComponent(SKYLOG_COLLECTIONS.gameLog)}&limit=100`,
        { headers }
      );

      if (!res.ok) return;

      const data = await res.json();
      const records = Array.isArray(data.records) ? data.records : [];
      const nextImported = new Set<string>();

      for (const record of records) {
        const value = record?.value ?? {};
        const tags = Array.isArray(value.tags) ? value.tags : [];
        const platform = typeof value.platform === 'string' ? value.platform.trim().toLowerCase() : '';
        const isSteamImport = tags.includes('import:steam') || platform === 'steam';
        const gameId = normalizeGameId(value.gameId);

        if (isSteamImport && gameId) {
          nextImported.add(gameId);
        }
      }

      importedSteamGameIds = nextImported;
    } catch (err) {
      console.warn('Failed to load existing Steam imports:', err);
    }
  }

  async function redirectToSteam() {
    window.location.href = '/api/steam/auth';
  }

  async function loadGamesForSteamId(sid: string) {
    isSearching = true;
    errorMsg = '';
    fetchedGames = [];
    matchedGames = [];
    selectedGames = {};

    try {
      const searchRes = await fetch(`/api/steam/owned?steamId=${encodeURIComponent(sid)}`);
      const data = await searchRes.json();
      
      if (!searchRes.ok) {
        throw new Error(data.error || 'Failed to fetch Steam profile data');
      }

      fetchedGames = data.games || [];
      if (fetchedGames.length === 0) {
        throw new Error('No games found in the public game list for this Steam profile.');
      }

      // Query IGDB to match Steam appids
      const appIds = fetchedGames.map((g: any) => g.appId);
      const matchRes = await fetch('/api/igdb/steam-match', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ appIds })
      });

      if (matchRes.ok) {
        matchedGames = await matchRes.json();
        // pre-select only games that have not already been imported from Steam
        matchedGames.forEach(mg => {
          selectedGames[mg.id] = !isAlreadyImported(mg);
        });
      }

      toast.show(`Loaded ${fetchedGames.length} games. ${matchedGames.length} matched with IGDB!`, 'success');
    } catch (err: any) {
      errorMsg = err.message || String(err);
      toast.show('Steam fetch failed.', 'error');
    } finally {
      isSearching = false;
    }
  }

  function handleDisconnect() {
    document.cookie = 'steam_id=; path=/; expires=Thu, 01 Jan 1970 00:00:01 GMT;';
    steamId = '';
    fetchedGames = [];
    matchedGames = [];
    selectedGames = {};
    toast.show('Steam account disconnected.', 'info');
  }

  function toggleSelectAll() {
    const importableGames = matchedGames.filter(mg => !isAlreadyImported(mg));
    const allSelected = importableGames.length > 0 && importableGames.every(mg => selectedGames[mg.id]);
    matchedGames.forEach(mg => {
      if (isAlreadyImported(mg)) return;
      selectedGames[mg.id] = !allSelected;
    });
  }

  async function startImport() {
    const repoDid = auth.user?.did;
    if (!repoDid) {
      toast.show('Sign in again before importing Steam games.', 'error');
      return;
    }

    const gamesToImport = matchedGames.filter(mg => selectedGames[mg.id] && !isAlreadyImported(mg));
    if (gamesToImport.length === 0) {
      toast.show('Select at least one new Steam game to import.', 'info');
      return;
    }

    isImporting = true;
    importLogs = [];
    let successCount = 0;

    for (const game of gamesToImport) {
      // Find playtime hours from Steam data
      const steamGame = fetchedGames.find(sg => String(sg.appId) === String(game.steamAppId));
      const hoursPlayed = steamGame ? Math.round(steamGame.hoursOnRecord) : undefined;
      
      try {
        const record = {
          $type: SKYLOG_COLLECTIONS.gameLog,
          gameId: game.id,
          gameTitle: game.title,
          gamePoster: game.coverUrl,
          status: 'backlog',
          hoursPlayed: hoursPlayed || undefined,
          platform: 'Steam',
          tags: ['import:steam'],
          createdAt: new Date().toISOString()
        };

        const createRes = await auth.agent.api.com.atproto.repo.createRecord({
          repo: repoDid,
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

        successCount++;
        importedSteamGameIds = new Set([...importedSteamGameIds, normalizeGameId(game.id)]);
        selectedGames[game.id] = false;
        importLogs = [...importLogs, `Successfully imported: ${game.title}`];
      } catch (err: any) {
        importLogs = [...importLogs, `Failed to import "${game.title}": ${err.message || String(err)}`];
      }
    }

    toast.show(`Import completed! Successfully added ${successCount} new games.`, 'success');
    isImporting = false;
  }
</script>

<div class="max-w-4xl mx-auto space-y-6 text-left py-6">
  <div class="space-y-1.5">
    <h1 class="font-sans font-bold text-[24px] md:text-[32px] text-white tracking-tighter uppercase flex items-center gap-3">
      <span class="material-symbols-outlined text-[#f38020] text-[28px] md:text-[36px]">move_to_inbox</span>
      Steam Game Importer
    </h1>
    <p class="font-sans text-[13px] text-[#bfc9c4]">
      Securely sign in to your Steam account to auto-discover and import your catalog of games onto ATProto.
    </p>
  </div>

  <div class="theme-panel rounded-sm p-6 space-y-5">
    {#if !steamId}
      <div class="theme-panel-deep flex flex-col items-center justify-center space-y-4 rounded-sm border-dashed p-8">
        <span class="theme-text-subtle material-symbols-outlined text-[36px]">lock</span>
        <div class="text-center space-y-1 max-w-md">
          <h3 class="font-sans font-bold text-white uppercase text-[14px]">Connect Steam Account</h3>
          <p class="theme-text-muted font-sans text-[12px] leading-relaxed">
            Sign in through Steam's secure official OpenID portal. This application will receive your unique SteamID, but will never see or access your password.
          </p>
        </div>
        <button
          onclick={redirectToSteam}
          disabled={isSearching}
          class="bg-orange-400 text-[#001c22] hover:bg-white hover:text-black font-mono text-[11px] font-bold uppercase tracking-widest py-2.5 px-6 rounded-sm transition-colors flex items-center gap-2 cursor-pointer"
        >
          <span class="material-symbols-outlined text-[16px]">vpn_key</span>
          Sign In with Steam
        </button>
      </div>
    {:else}
      <div class="theme-panel-deep flex items-center justify-between rounded-sm p-4">
        <div class="flex items-center gap-3">
          <span class="material-symbols-outlined text-[20px] text-[#f38020]">check_circle</span>
          <div>
            <h4 class="font-sans font-bold text-white text-[13px]">Connected to Steam</h4>
            <p class="theme-text-muted font-mono text-[10px]">SteamID: {steamId}</p>
          </div>
        </div>
        <div class="flex items-center gap-3">
          <button
            onclick={() => loadGamesForSteamId(steamId)}
            disabled={isSearching || isImporting}
            class="bg-orange-400 text-[#001c22] hover:bg-white hover:text-black font-mono text-[10px] font-bold uppercase tracking-widest py-1.5 px-4 rounded-sm transition-all flex items-center gap-1.5 cursor-pointer"
          >
            {#if isSearching}
              <span class="material-symbols-outlined text-[14px] animate-spin">progress_activity</span>
              Syncing…
            {:else}
              <span class="material-symbols-outlined text-[14px]">sync</span>
              Sync Catalog
            {/if}
          </button>
          <button
            onclick={handleDisconnect}
            disabled={isSearching || isImporting}
            class="border border-zinc-700 bg-zinc-800/30 hover:bg-zinc-850 font-mono text-[10px] uppercase tracking-widest text-zinc-500 hover:text-rose-400 px-3 py-1.5 rounded-sm transition-all cursor-pointer"
          >
            Disconnect
          </button>
        </div>
      </div>
    {/if}

    {#if errorMsg}
      <div class="flex items-start gap-2.5 bg-rose-950/30 border border-rose-900 rounded-sm px-4 py-3">
        <span class="material-symbols-outlined text-rose-400 text-[18px] mt-0.5 flex-shrink-0">error_outline</span>
        <p class="font-sans text-[12px] text-rose-400 leading-relaxed">{errorMsg}</p>
      </div>
    {/if}
  </div>

  {#if fetchedGames.length > 0}
    <div class="bg-[#201f1f] border border-[#262626] rounded-sm p-6 space-y-6">
      <div class="flex items-center justify-between border-b border-[#262626] pb-3.5 flex-wrap gap-4">
        <div>
          <h2 class="font-sans font-bold text-[18px] text-white tracking-tight uppercase">
            Discovered Games ({fetchedGames.length})
          </h2>
          <p class="font-sans text-[12px] text-[#bfc9c4] mt-0.5">
            {matchedGames.length} of these games successfully mapped to IGDB library references.
          </p>
        </div>

        {#if matchedGames.length > 0}
          <div class="flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:items-center">
            <button
              onclick={toggleSelectAll}
              disabled={isImporting}
              class="w-full border border-zinc-700 bg-zinc-800/30 hover:bg-zinc-850 font-mono text-[9px] uppercase tracking-widest text-[#bfc9c4] hover:text-white px-3 py-1.5 rounded-sm transition-all cursor-pointer sm:w-auto"
            >
              Select / Deselect All
            </button>
            <button
              onclick={startImport}
              disabled={isImporting || matchedGames.every(mg => isAlreadyImported(mg))}
              class="w-full justify-center bg-orange-400 text-[#001c22] hover:bg-white hover:text-black font-mono text-[9px] font-bold uppercase tracking-widest py-1.5 px-4 rounded-sm transition-all disabled:opacity-50 flex items-center gap-1.5 cursor-pointer sm:w-auto"
            >
              {#if isImporting}
                <span class="material-symbols-outlined text-[14px] animate-spin">progress_activity</span>
                Importing…
              {:else}
                Import Selected ({matchedGames.filter(mg => selectedGames[mg.id] && !isAlreadyImported(mg)).length})
              {/if}
            </button>
          </div>
        {/if}
      </div>

      {#if matchedGames.length > 0}
        <div class="grid grid-cols-[repeat(auto-fit,minmax(8.5rem,1fr))] gap-4 sm:gap-5">
          {#each matchedGames as game (game.id)}
            <div 
              class="relative border rounded-sm p-3 transition-all text-left flex flex-col justify-between h-full cursor-pointer select-none
              {isAlreadyImported(game) ? 'bg-[#171717] border-[#262626] opacity-55 cursor-not-allowed' : selectedGames[game.id] ? 'bg-cyan-950/20 border-orange-400/60 shadow-[0_0_15px_rgba(34,211,238,0.08)]' : 'bg-[#131313] border-[#262626] hover:border-zinc-500'}"
              onclick={() => toggleGameSelection(game)}
              onkeydown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  toggleGameSelection(game);
                }
              }}
              role="button"
              tabindex={isAlreadyImported(game) ? -1 : 0}
              aria-disabled={isAlreadyImported(game)}
              aria-pressed={selectedGames[game.id]}
            >
              <!-- Checkbox Indicator -->
              <span class="absolute top-2.5 right-2.5 z-20 w-4 h-4 rounded-full border flex items-center justify-center transition-all
                {isAlreadyImported(game) ? 'bg-[#262626] border-[#262626] text-[#f38020]' : selectedGames[game.id] ? 'bg-orange-400 border-orange-400 text-[#001c22]' : 'border-zinc-700 bg-zinc-900'}"
              >
                {#if isAlreadyImported(game)}
                  <span class="material-symbols-outlined text-[10px] font-bold">done_all</span>
                {:else if selectedGames[game.id]}
                  <span class="material-symbols-outlined text-[10px] font-bold">check</span>
                {/if}
              </span>

              <GameCard
                id={game.id}
                title={game.title}
                coverUrl={game.coverUrl}
                releaseYear={game.releaseYear}
                rating={game.rating}
              />
              <div class="mt-3 pt-2.5 border-t border-[#262626]/60 font-mono text-[9px] text-[#bfc9c4] flex items-center justify-between">
                <span>{isAlreadyImported(game) ? 'Imported' : 'Steam Playtime'}</span>
                <span class="text-orange-400 font-bold">
                  {#if isAlreadyImported(game)}
                    Added
                  {:else}
                    {fetchedGames.find(sg => String(sg.appId) === String(game.steamAppId))?.hoursOnRecord?.toFixed(1) || 0}h
                  {/if}
                </span>
              </div>
            </div>
          {/each}
        </div>
      {:else}
        <div class="bg-[#131313] border border-[#262626] rounded-sm p-12 text-center flex flex-col items-center justify-center space-y-4">
          <span class="material-symbols-outlined text-[32px] text-zinc-600">search_off</span>
          <p class="font-sans text-[13px] text-[#bfc9c4] max-w-sm">
            Could not resolve matching IGDB ids for any Steam games in this list.
          </p>
        </div>
      {/if}
    </div>
  {/if}

  {#if importLogs.length > 0}
    <div class="bg-[#201f1f] border border-[#262626] rounded-sm p-5 space-y-3">
      <h3 class="font-mono text-[10px] uppercase tracking-wider text-[#bfc9c4]">Import Log Feed</h3>
      <div class="bg-zinc-900 border border-[#262626] rounded-sm p-4 h-44 overflow-y-auto font-mono text-[10.5px] leading-relaxed text-zinc-400 space-y-1">
        {#each importLogs as log}
          <div class={log.startsWith('Failed') ? 'text-rose-400' : 'text-[#f38020]'}>{log}</div>
        {/each}
      </div>
    </div>
  {/if}
</div>
