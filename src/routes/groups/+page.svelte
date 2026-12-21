<script lang="ts">
  import { onMount, onDestroy, tick } from 'svelte';
  import { auth } from '$lib/atproto/auth.svelte';
  import { fade, slide, scale } from 'svelte/transition';
  import { afterNavigate, goto, replaceState } from '$app/navigation';
  import { page } from '$app/state';
  import { toast } from '$lib/toast.svelte';
  import type { Game } from '$lib/igdb/types';
  import { getGroupGameHref, getGameHref } from '$lib/games';
  import { buildAvatarFallback, resolveAvatar } from '$lib/avatar';
  import HostLobbyModal from '$lib/components/groups/HostLobbyModal.svelte';
  import SelectedLobbyModal from '$lib/components/groups/SelectedLobbyModal.svelte';
  import ReportModal from '$lib/components/ReportModal.svelte';
  import {
    createReplyReference as createReplyReferenceHelper,
    getLobbyPlatformOptions as getLobbyPlatformOptionsHelper,
    getProxiedUrl as getProxiedUrlHelper,
    getReplyPreviewText as getReplyPreviewTextHelper,
    isLegacyMockChat as isLegacyMockChatHelper,
    isLobbyFull as isLobbyFullHelper,
    lobbyToRecord as lobbyToRecordHelper,
    mergeLobbies as mergeLobbiesHelper,
    mergeMessages as mergeMessagesHelper,
    normalizePlatformFilter as normalizePlatformFilterHelper,
    parseAtUri as parseAtUriHelper
  } from '$lib/groups/helpers';
  import { SKYLOG_COLLECTIONS } from '$lib/atproto/collections';
  import { registerManagedAtprotoRecord } from '$lib/atproto/managedRecords';
  import { isPrimaryAdminHandle } from '$lib/admin';
  import { filterExpiredLobbies, LOBBY_EXPIRY_MS, sanitizeVoiceLink } from '$lib/lobbies';

  let { data } = $props();

  interface ChatMessage {
    id: string;
    username: string;
    handle: string;
    avatar: string;
    text: string;
    timestamp: string;
    createdAt?: string;
    isUser?: boolean;
    isSpoiler?: boolean;
    did?: string;
    replyTo?: {
      id: string;
      username: string;
      handle?: string;
      text: string;
    };
  }

  type ReplyTarget = NonNullable<ChatMessage['replyTo']>;

  interface Lobby {
    id: string;
    uri?: string;
    cid?: string;
    repo?: string;
    rkey?: string;
    createdAt?: string;
    updatedAt?: string;
    gameId: string;
    gameTitle: string;
    gamePoster: string;
    title: string;
    description: string;
    platform: string;
    hostName: string;
    hostAvatar: string;
    currentPlayers: number;
    maxPlayers: number;
    micRequired: boolean;
    voiceLink?: string;
    members: { name: string; handle: string; avatar: string; isReady: boolean; isHost: boolean; isUser?: boolean; did?: string }[];
    lobbyChat: ChatMessage[];
  }

  const initialSnapshot = (() => ({
    trendingGames: (Array.isArray(data.trendingGames) ? data.trendingGames : []) as Game[],
    initialGame: (data.initialGame ?? null) as Game | null,
    initialLobbies: (Array.isArray(data.initialLobbies) ? data.initialLobbies : []) as Lobby[],
    initialChatMessages: (Array.isArray(data.initialChatMessages) ? data.initialChatMessages : []) as ChatMessage[],
    hasInitialLobbies: Boolean(data.hasInitialLobbies)
  }))();

  const trendingGames = $derived(initialSnapshot.trendingGames);

  // Game-specific mock message databases
  const MOCK_MESSAGES_DB: Record<string, string[]> = {
    'elden ring': [
      "Has anyone beaten Malenia without getting hit? I'm struggling so hard on phase 2.",
      "Try using blood loss or frost builds, makes it way easier.",
      "I'm doing a Level 1 run right now, currently stuck at Radagon.",
      "LFG for Radahn, password is 'pot' at the portal.",
      "Just got the Moonlight Greatsword! The questline was so long but worth it.",
      "Anyone down for some seamless co-op later?",
      "Vigor is not a suggestion guys, please level it up lmao",
      "Which ending did you guys choose on your first playthrough?"
    ],
    'helldivers 2': [
      "For Super Earth! We need to defend Malevelon Creek.",
      "500kg bomb is so satisfying when you hit a Bile Titan directly.",
      "Are servers stable today? Down to play some diff 9 operations.",
      "Add me, my friend code is #4829-1234.",
      "Quasar cannon is easily my favorite support weapon right now.",
      "Watch out for team damage! Some guy kept air-striking our lobby.",
      "Need 2 solid players to farm super samples on Helldive difficulty.",
      "Who else is running the light armor for speed? Heavy armor feels too sluggish."
    ],
    'valorant': [
      "Ranked is so toxic today, I just want to hit Diamond.",
      "Need 1 controller for our team, playing in 10 mins.",
      "That Jett buff is crazy.",
      "Anyone down for some swiftplays? Chill vibes only.",
      "My aim is so inconsistent. One game I'm dropping 30, next game I'm single digits.",
      "Can we talk about the new map? It feels so defense-sided.",
      "Eco round buy a Sheriff and play slow, don't rush main.",
      "Lining up Sova darts is basically geometry class."
    ],
    'hades ii': [
      "Melinoë\'s staff build with Poseidon boon is broken.",
      "How many runs did it take you guys to beat Chronos the first time?",
      "I love the new artwork and character designs so much.",
      "The gathering tools mechanic is nice but I keep forgetting my shovel.",
      "Sister Blades with Apollo's sprint feels extremely fast.",
      "Which arcana cards are you guys prioritizing?",
      "Hecate is such a cool boss fight, the music during phase 3 slaps.",
      "Is it just me or is the underworld path much harder than the surface path?"
    ],
    'minecraft': [
      "Starting a new vanilla SMP server. Whitelist only, message me to join!",
      "Found a huge cave system right under my base, tons of diamonds.",
      "Anybody good at redstone? I need help with an auto sorter.",
      "Let's build a massive castle tonight. Need resource gatherers.",
      "Which texture pack are you guys running? Looking for a medieval style.",
      "Be careful in the nether, lost my netherite gear to a lava pool.",
      "I finally automated my iron farm! Best feeling ever.",
      "Who is hosting the server? Need to check if spawn protection is off."
    ],
    'general': [
      "This game is so underrated honestly.",
      "Has anyone played the new DLC yet? Is it worth it?",
      "Thinking of picking this up on Steam sale. Is it active?",
      "The soundtrack is a absolute masterpiece.",
      "Just started playing today! Any tips or tricks for beginners?",
      "LFG for casual matches, got a mic.",
      "The boss fights in this game are designed beautifully.",
      "What platform is everyone playing on? PC here."
    ]
  };

  const MOCK_GAMERS = [
    { name: 'Jay Graber', handle: 'jay.bsky.social', avatar: buildAvatarFallback('Jay Graber', 'jay.bsky.social') },
    { name: 'Paul Frazee', handle: 'pfrazee.com', avatar: buildAvatarFallback('Paul Frazee', 'pfrazee.com') },
    { name: 'David Holms', handle: 'dholms.xyz', avatar: buildAvatarFallback('David Holms', 'dholms.xyz') },
    { name: 'Alice', handle: 'alice.bsky.social', avatar: buildAvatarFallback('Alice', 'alice.bsky.social') },
    { name: 'Why the Lucky Stiff', handle: 'why.bsky.social', avatar: buildAvatarFallback('Why the Lucky Stiff', 'why.bsky.social') },
    { name: 'Gavin Wood', handle: 'gavin.bsky.social', avatar: buildAvatarFallback('Gavin Wood', 'gavin.bsky.social') },
    { name: 'Rose', handle: 'rose.bsky.social', avatar: buildAvatarFallback('Rose', 'rose.bsky.social') },
    { name: 'Charlie', handle: 'charlie.bsky.social', avatar: buildAvatarFallback('Charlie', 'charlie.bsky.social') }
  ];

  // Core reactive states
  let searchQuery = $state('');
  let searchResults = $state<Game[]>([]);
  let isSearching = $state(false);
  let showSuggestions = $state(false);
  let focusedSuggestionIndex = $state(-1);
  let searchAbortController: AbortController | null = null;
  const suggestionsListId = 'group-game-search-suggestions';

  // Active game group chat states
  let activeGame = $state<Game | null>(initialSnapshot.initialGame);
  let chatMessages = $state<ChatMessage[]>(initialSnapshot.initialChatMessages);
  let currentMessageText = $state('');
  let gameReplyTarget = $state<ChatMessage | null>(null);
  let isGameMessageSpoiler = $state(false);
  let isLobbyModalOpen = $state(false);
  let pendingAdminDeleteKey = $state('');

  // Lobby Finder states
  let activeLobbies = $state<Lobby[]>(initialSnapshot.initialLobbies);
  let selectedLobby = $state<Lobby | null>(null);
  let userLobbyId = $state<string | null>(null);
  let isUserReadyInLobby = $state(false);
  let lobbyChatText = $state('');
  let lobbyReplyTarget = $state<ChatMessage | null>(null);
  let isLobbyMessageSpoiler = $state(false);
  let isLoadingLobbies = $state(false);
  let revealedChatSpoilers = $state(new Set<string>());
  let lobbyPlatformFilter = $state('all');

  // Report states
  let isReportModalOpen = $state(false);
  let reportSubjectType = $state<'group_message'>('group_message');
  let reportSubjectId = $state('');
  let reportReportedUserDid = $state<string | undefined>(undefined);

  function openReportModalForGroupMessage(msg: ChatMessage) {
    if (!auth.user) {
      toast.show('Please sign in to report messages.', 'info');
      return;
    }
    reportSubjectType = 'group_message';
    reportSubjectId = msg.id;
    reportReportedUserDid = msg.did || (msg.id.startsWith('at://') ? msg.id.replace('at://', '').split('/')[0] : undefined);
    isReportModalOpen = true;
  }

  // Lobby Creator Form states
  let newLobbyTitle = $state('');
  let newLobbyDesc = $state('');
  let newLobbyPlatform = $state('PC');
  let newLobbyMaxPlayers = $state(4);
  let newLobbyMic = $state(true);
  let newLobbyVoice = $state('');

  // Timers and simulation intervals
  let chatScrollContainer: HTMLDivElement | null = $state(null);
  let lobbyChatScrollContainer: HTMLDivElement | null = $state(null);
  let lobbyRefreshInterval: ReturnType<typeof setInterval> | undefined;
  let gameChatRefreshInterval: ReturnType<typeof setInterval> | undefined;
  let lastRouteGameKey = '';
  let documentPointerDownHandler: ((e: PointerEvent) => void) | null = null;

  async function scrollGroupsPageToTop() {
    await tick();
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }

  function readPendingGroupGame(requestedGame: string) {
    if (typeof sessionStorage === 'undefined') return null;

    try {
      const raw = sessionStorage.getItem('skylog_pending_group_game');
      if (!raw) return null;
      const pendingGame = JSON.parse(raw) as Game;
      if (!pendingGame?.id || !pendingGame?.title || !isRequestedGame(pendingGame, requestedGame)) {
        return null;
      }
      sessionStorage.removeItem('skylog_pending_group_game');
      return pendingGame;
    } catch {
      sessionStorage.removeItem('skylog_pending_group_game');
      return null;
    }
  }

  async function openGameFromRoute(url: URL, options: { preferInitialData?: boolean } = {}) {
    if (url.pathname !== '/groups') return;

    const requestedGame = url.searchParams.get('game') || url.searchParams.get('gameId') || '';
    if (!requestedGame) return;
    if (requestedGame === lastRouteGameKey && activeGame) return;

    lastRouteGameKey = requestedGame;

    const pendingGame = readPendingGroupGame(requestedGame);
    if (pendingGame) {
      activeGame = pendingGame;
      hydrateGameChat(pendingGame);
      void loadSharedGameChat(pendingGame.id);
      await scrollGroupsPageToTop();
      return;
    }

    const loadedGame = options.preferInitialData ? (data.initialGame as Game | null) : null;
    if (loadedGame && isRequestedGame(loadedGame, requestedGame)) {
      activeGame = loadedGame;
      hydrateGameChat(loadedGame, (Array.isArray(data.initialChatMessages) ? data.initialChatMessages : []) as ChatMessage[]);
      await scrollGroupsPageToTop();
      return;
    }

    await loadGameGroup(requestedGame, { updateUrl: false });
  }

  // Load state and dynamic router query mapping
  onMount(async () => {
    documentPointerDownHandler = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      const searchInput = document.querySelector('input[role="combobox"]');
      const suggestionsDropdown = document.getElementById(suggestionsListId);
      const isInsideSearch = searchInput?.contains(target) || suggestionsDropdown?.contains(target);
      if (!isInsideSearch) {
        showSuggestions = false;
        focusedSuggestionIndex = -1;
      }
    };
    document.addEventListener('pointerdown', documentPointerDownHandler, true);

    if (!initialSnapshot.hasInitialLobbies) {
      void loadLobbies();
    }
    lobbyRefreshInterval = setInterval(() => {
      loadLobbies();
    }, 15000);
    gameChatRefreshInterval = setInterval(() => {
      if (activeGame) loadSharedGameChat(activeGame.id);
    }, 5000);

    if (initialSnapshot.initialGame) {
      activeGame = initialSnapshot.initialGame;
      hydrateGameChat(initialSnapshot.initialGame, initialSnapshot.initialChatMessages);
      await scrollGroupsPageToTop();
    } else {
      await openGameFromRoute(new URL(window.location.href), { preferInitialData: true });
    }
  });

  afterNavigate(({ to }) => {
    if (!to?.url) return;
    void openGameFromRoute(to.url, { preferInitialData: true });
  });

  $effect(() => {
    const requestedGame = page.url.searchParams.get('game') || page.url.searchParams.get('gameId') || '';
    if (!requestedGame || requestedGame === lastRouteGameKey) return;

    lastRouteGameKey = requestedGame;
    const loadedGame = data.initialGame as Game | null;
    if (loadedGame && isRequestedGame(loadedGame, requestedGame)) {
      activeGame = loadedGame;
      hydrateGameChat(loadedGame, (Array.isArray(data.initialChatMessages) ? data.initialChatMessages : []) as ChatMessage[]);
      void scrollGroupsPageToTop();
      return;
    }

    void loadGameGroup(requestedGame, { updateUrl: false });
  });

  // Automatically scroll chat window to bottom on new messages
  $effect(() => {
    if (chatMessages.length && chatScrollContainer) {
      setTimeout(() => {
        if (chatScrollContainer) {
          chatScrollContainer.scrollTop = chatScrollContainer.scrollHeight;
        }
      }, 50);
    }
  });

  $effect(() => {
    if (selectedLobby?.lobbyChat.length && lobbyChatScrollContainer) {
      setTimeout(() => {
        if (lobbyChatScrollContainer) {
          lobbyChatScrollContainer.scrollTop = lobbyChatScrollContainer.scrollHeight;
        }
      }, 50);
    }
  });

  // Autocomplete search
  let searchTimeout: any = null;
  function handleSearchInput(e: Event) {
    const value = (e.target as HTMLInputElement).value;
    searchQuery = value;
    focusedSuggestionIndex = -1;
    clearTimeout(searchTimeout);
    searchTimeout = setTimeout(async () => {
      if (value.trim().length < 2) {
        searchResults = [];
        showSuggestions = false;
        return;
      }
      searchAbortController?.abort();
      searchAbortController = new AbortController();
      isSearching = true;
      try {
        const res = await fetch(`/api/igdb/search?q=${encodeURIComponent(value.trim())}&limit=5`, {
          signal: searchAbortController.signal
        });
        if (res.ok) {
          searchResults = await res.json();
          showSuggestions = searchResults.length > 0;
        }
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          console.error('Search failed:', err);
        }
      } finally {
        isSearching = false;
      }
    }, 300);
  }

  function handleSearchKeydown(e: KeyboardEvent) {
    if (!showSuggestions || searchResults.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      focusedSuggestionIndex = (focusedSuggestionIndex + 1) % searchResults.length;
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      focusedSuggestionIndex = (focusedSuggestionIndex - 1 + searchResults.length) % searchResults.length;
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const selectIndex = focusedSuggestionIndex >= 0 ? focusedSuggestionIndex : 0;
      if (searchResults[selectIndex]) {
        loadGameGroup(searchResults[selectIndex].id);
      }
    } else if (e.key === 'Escape') {
      showSuggestions = false;
      focusedSuggestionIndex = -1;
    }
  }

  // Load a game group and initiate simulation
  function isRequestedGame(game: Game, request: string) {
    const normalizedRequest = request.trim().toLowerCase();
    return (
      game.id.toLowerCase() === normalizedRequest ||
      game.id.replace(/^igdb-/, '').toLowerCase() === normalizedRequest.replace(/^igdb-/, '') ||
      String(game.slug || '').toLowerCase() === normalizedRequest ||
      game.title.toLowerCase() === normalizedRequest.replace(/-/g, ' ')
    );
  }

  async function fetchJsonWithTimeout(url: string, timeoutMs = 6000) {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) return null;
      return res.json();
    } finally {
      window.clearTimeout(timeout);
    }
  }

  async function resolveGameGroup(gameKey: string) {
    const trimmed = gameKey.trim();
    if (!trimmed) return null;

    const numericId = trimmed.startsWith('igdb-') ? trimmed.replace('igdb-', '') : trimmed;
    if (/^\d+$/.test(numericId)) {
      const list = await fetchJsonWithTimeout(`/api/igdb/batch?ids=${encodeURIComponent(numericId)}`);
      return Array.isArray(list) && list.length > 0 ? list[0] as Game : null;
    }

    const list = await fetchJsonWithTimeout(`/api/igdb/search?q=${encodeURIComponent(trimmed.replace(/-/g, ' '))}&limit=1`);
    return Array.isArray(list) && list.length > 0 ? list[0] as Game : null;
  }

  async function loadGameGroup(gameId: string, options: { updateUrl?: boolean } = {}) {
    const { updateUrl = true } = options;
    showSuggestions = false;
    focusedSuggestionIndex = -1;
    searchQuery = '';
    
    try {
      const matched = await resolveGameGroup(gameId);
      if (matched) {
        activeGame = matched;
        hydrateGameChat(matched);
        loadSharedGameChat(matched.id);
        await scrollGroupsPageToTop();

        if (updateUrl) {
          const href = getGroupGameHref(matched);
          lastRouteGameKey = new URLSearchParams(href.split('?')[1] || '').get('game') || matched.id;
          replaceState(href, {});
        }
      } else {
        toast.show('Game not found.', 'error');
      }
    } catch (err) {
      toast.show('Failed to open game chat group.', 'error');
      console.error(err);
    }
  }

  function generateDefaultMessages(gameTitle: string) {
    chatMessages = [];
  }

  function isLegacyMockChat(messages: ChatMessage[]) {
    return isLegacyMockChatHelper(messages);
  }

  function mergeMessages(local: ChatMessage[], remote: ChatMessage[]) {
    return mergeMessagesHelper(local, remote, auth.user?.handle);
  }

  function createReplyReference(message: ChatMessage) {
    return createReplyReferenceHelper(message);
  }

  function getReplyPreviewText(message: ChatMessage | ReplyTarget) {
    return getReplyPreviewTextHelper(message);
  }

  function findGameReplyMessage(id: string) {
    return chatMessages.find((message) => message.id === id);
  }

  function findLobbyReplyMessage(id: string) {
    return selectedLobby?.lobbyChat.find((message) => message.id === id);
  }

  function scrollChatMessageIntoView(id: string) {
    const element = document.getElementById(`chat-message-${id}`) || document.getElementById(`lobby-chat-message-${id}`);
    element?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  function toggleChatSpoilerReveal(id: string) {
    if (revealedChatSpoilers.has(id)) {
      revealedChatSpoilers.delete(id);
    } else {
      revealedChatSpoilers.add(id);
    }
    revealedChatSpoilers = new Set(revealedChatSpoilers);
  }

  function hydrateGameChat(game: Game, serverMessages: ChatMessage[] = []) {
    if (serverMessages.length) {
      chatMessages = mergeMessages([], serverMessages);
      return;
    }
    generateDefaultMessages(game.title);
    loadSharedGameChat(game.id);
  }

  async function loadSharedGameChat(gameId: string) {
    try {
      const res = await fetch(`/api/group-chat/${encodeURIComponent(gameId)}`);
      if (!res.ok) return;
      const data = await res.json();
      const messages = Array.isArray(data.messages) ? data.messages : [];
      chatMessages = mergeMessages(chatMessages, messages);
    } catch (err) {
      console.warn('Failed to load shared game chat:', err);
    }
  }

  async function syncGameChatMessage(gameId: string, message: ChatMessage) {
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      const serviceAuthToken = await auth.getServiceAuthToken();
      if (serviceAuthToken) {
        headers.Authorization = `Bearer ${serviceAuthToken}`;
      }
      const res = await fetch(`/api/group-chat/${encodeURIComponent(gameId)}`, {
        method: 'POST',
        headers,
        body: JSON.stringify(message)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Failed to sync game chat message');
      }
      if (data.message) {
        chatMessages = mergeMessages(chatMessages.filter(item => item.id !== message.id), [data.message]);
      }
      return true;
    } catch (err) {
      console.warn('Failed to sync game chat message:', err);
      toast.show(err instanceof Error ? err.message : 'Failed to sync game chat message', 'error');
      return false;
    }
  }

  async function adminDeleteGameChatMessage(gameId: string, messageId: string) {
    if (!isPrimaryAdminHandle(auth.user?.handle)) return;
    const key = `game:${gameId}:${messageId}`;
    pendingAdminDeleteKey = key;

    try {
      const res = await fetch('/api/admin/content', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'delete',
          targetType: 'group_message',
          gameId,
          messageId,
          note: 'Deleted inline from groups page game chat'
        })
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to delete message');
      chatMessages = chatMessages.filter((message) => message.id !== messageId);
      toast.show('Group chat message deleted.', 'success');
    } catch (err: any) {
      toast.show(err?.message || 'Failed to delete message', 'error');
    } finally {
      pendingAdminDeleteKey = '';
    }
  }

  function getCurrentUserKey() {
    return auth.user?.did || auth.user?.handle || '';
  }

  function isCurrentUserMember(member: Lobby['members'][number]) {
    const handle = auth.user?.handle || '';
    return Boolean(handle && member.handle === handle);
  }

  function normalizeLobby(lobby: Lobby): Lobby {
    const currentPlayers = lobby.members?.length || lobby.currentPlayers || 0;
    return {
      ...lobby,
      currentPlayers,
      members: (lobby.members || []).map((member) => ({
        ...member,
        isUser: isCurrentUserMember(member)
      })),
      lobbyChat: (lobby.lobbyChat || []).map((message) => ({
        ...message,
        isUser: Boolean(auth.user?.handle && message.handle === auth.user.handle)
      }))
    };
  }

  function parseAtUri(uri: string | undefined) {
    return parseAtUriHelper(uri);
  }

  function lobbyToRecord(lobby: Lobby) {
    return lobbyToRecordHelper(lobby);
  }

  function mergeLobbies(local: Lobby[], remote: Lobby[]) {
    return mergeLobbiesHelper(local, remote, normalizeLobby);
  }

  async function persistLobby(lobby: Lobby) {
    await auth.restorePromise;
    let syncedLobby = await syncLobbyToAppServer(lobby);
    if (!(await auth.ensureWritableSession()) || !auth.user?.did) {
      return syncedLobby;
    }

    lobby = syncedLobby;
    const record = lobbyToRecord(lobby);
    const parsed = parseAtUri(lobby.uri);
    try {
      if (parsed?.rkey) {
        const result = await auth.agent.api.com.atproto.repo.putRecord({
          repo: parsed.repo,
          collection: SKYLOG_COLLECTIONS.groupLobby,
          rkey: parsed.rkey,
          record
        });
        await registerManagedAtprotoRecord({
          uri: result.data.uri,
          cid: result.data.cid,
          subjectType: 'group',
          recordValue: record,
          createdAt: record.createdAt
        });
        return { ...lobby, uri: result.data.uri, cid: result.data.cid, repo: parsed.repo, rkey: parsed.rkey };
      }

      const result = await auth.agent.api.com.atproto.repo.createRecord({
        repo: auth.user.did,
        collection: SKYLOG_COLLECTIONS.groupLobby,
        record
      });
      await registerManagedAtprotoRecord({
        uri: result.data.uri,
        cid: result.data.cid,
        subjectType: 'group',
        recordValue: record,
        createdAt: record.createdAt
      });
      const persisted = { ...lobby, uri: result.data.uri, cid: result.data.cid, repo: auth.user.did, rkey: parseAtUri(result.data.uri)?.rkey };
      await deleteLobbyFromAppServer(lobby);
      await syncLobbyToAppServer(persisted);
      return persisted;
    } catch (err) {
      console.warn('Bluesky lobby sync failed; using shared app lobby store instead:', err);
      return syncedLobby;
    }
  }

  async function syncLobbyToAppServer(lobby: Lobby) {
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      const serviceAuthToken = await auth.getServiceAuthToken();
      if (serviceAuthToken) {
        headers.Authorization = `Bearer ${serviceAuthToken}`;
      }
      const res = await fetch('/api/lobbies', {
        method: 'POST',
        headers,
        body: JSON.stringify(normalizeLobby(lobby))
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Failed to sync lobby to app server');
      }
      return data.lobby ? normalizeLobby(data.lobby) : lobby;
    } catch (err) {
      console.warn('Failed to sync lobby to app server:', err);
      throw err;
    }
  }

  async function deleteLobbyFromAppServer(lobby: Lobby) {
    try {
      const key = lobby.uri || lobby.id;
      const headers: Record<string, string> = {};
      const serviceAuthToken = await auth.getServiceAuthToken();
      if (serviceAuthToken) headers.Authorization = `Bearer ${serviceAuthToken}`;
      await fetch(`/api/lobbies?id=${encodeURIComponent(key)}`, {
        method: 'DELETE',
        headers
      });
    } catch (err) {
      console.warn('Failed to remove lobby from app server:', err);
    }
  }

  async function adminDeleteLobbyMessage(lobbyKey: string, messageId: string) {
    if (!isPrimaryAdminHandle(auth.user?.handle) || !selectedLobby) return;
    const key = `lobby-message:${lobbyKey}:${messageId}`;
    pendingAdminDeleteKey = key;

    try {
      const res = await fetch('/api/admin/content', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'delete',
          targetType: 'lobby_message',
          lobbyKey,
          messageId,
          note: 'Deleted inline from groups page lobby chat'
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to delete lobby message');

      selectedLobby = {
        ...selectedLobby,
        lobbyChat: selectedLobby.lobbyChat.filter((message) => message.id !== messageId)
      };
      activeLobbies = activeLobbies.map((lobby) =>
        (lobby.uri || lobby.id) === lobbyKey
          ? { ...lobby, lobbyChat: (lobby.lobbyChat || []).filter((message) => message.id !== messageId) }
          : lobby
      );
      toast.show('Lobby chat message deleted.', 'success');
    } catch (err: any) {
      toast.show(err?.message || 'Failed to delete lobby message', 'error');
    } finally {
      pendingAdminDeleteKey = '';
    }
  }

  async function adminDeleteLobby(lobbyKey: string) {
    if (!isPrimaryAdminHandle(auth.user?.handle)) return;
    const key = `lobby:${lobbyKey}`;
    pendingAdminDeleteKey = key;

    try {
      const lobby = activeLobbies.find((item) => (item.uri || item.id) === lobbyKey) || selectedLobby;
      const isAtprotoLobby = Boolean(lobby?.uri?.startsWith('at://'));
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (auth.accessToken) {
        headers.Authorization = `Bearer ${auth.accessToken}`;
      }

      const res = await fetch(isAtprotoLobby ? '/api/admin/records' : '/api/admin/content', {
        method: 'POST',
        headers,
        body: JSON.stringify(
          isAtprotoLobby
            ? {
                uri: lobby?.uri,
                note: 'Deleted inline from groups page lobby'
              }
            : {
                action: 'delete',
                targetType: 'lobby',
                lobbyKey,
                note: 'Deleted inline from groups page lobby'
              }
        )
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to delete lobby');

      activeLobbies = activeLobbies.filter((lobby) => (lobby.uri || lobby.id) !== lobbyKey);
      if ((selectedLobby?.uri || selectedLobby?.id) === lobbyKey) {
        selectedLobby = null;
      }
      toast.show('Lobby deleted.', 'success');
    } catch (err: any) {
      toast.show(err?.message || 'Failed to delete lobby', 'error');
    } finally {
      pendingAdminDeleteKey = '';
    }
  }

  async function loadAppLobbies() {
    try {
      const res = await fetch('/api/lobbies');
      if (!res.ok) return [];
      const data = await res.json();
      return Array.isArray(data.lobbies) ? filterExpiredLobbies(data.lobbies.map(normalizeLobby) as Lobby[]) : [];
    } catch (err) {
      console.warn('Failed to load app lobbies:', err);
      return [];
    }
  }

  async function loadLobbies(options: { preserveExisting?: boolean } = {}) {
    const { preserveExisting = false } = options;
    let baseLobbies = preserveExisting ? activeLobbies : [];
    if (!preserveExisting) {
      activeLobbies = [];
    }

    isLoadingLobbies = true;
    const appLobbies = await loadAppLobbies();
    activeLobbies = mergeLobbies(baseLobbies, appLobbies);
    if (selectedLobby) {
      selectedLobby = activeLobbies.find((lobby) => (lobby.uri || lobby.id) === (selectedLobby?.uri || selectedLobby?.id)) || null;
    }
    isLoadingLobbies = false;
  }

  function getProxiedUrl(url: string | undefined | null) {
    return getProxiedUrlHelper(url);
  }

  async function requireWritableAuth() {
    await auth.restorePromise;
    if (!auth.user) {
      goto('/login');
      return false;
    }

    const accessToken = await auth.ensureFreshAccessToken();
    if (!accessToken) {
      goto('/login');
      return false;
    }

    return true;
  }

  // Handle user sending message
  async function handleSendMessage() {
    if (!currentMessageText.trim() || !activeGame) return;
    if (!(await requireWritableAuth())) return;
    
    const userProfile = auth.user;
    const now = new Date();
    const time = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      username: userProfile?.displayName || userProfile?.handle || 'You',
      handle: userProfile?.handle || '',
      avatar: resolveAvatar(userProfile?.avatar, userProfile?.displayName, userProfile?.handle),
      text: currentMessageText.trim(),
      timestamp: time,
      createdAt: now.toISOString(),
      isUser: true,
      isSpoiler: isGameMessageSpoiler,
      did: userProfile?.did || undefined,
      replyTo: gameReplyTarget ? createReplyReference(gameReplyTarget) : undefined
    };

    chatMessages = [...chatMessages, userMsg];
    const synced = await syncGameChatMessage(activeGame.id, userMsg);
    if (!synced) {
      chatMessages = chatMessages.filter((message) => message.id !== userMsg.id);
      return;
    }
    currentMessageText = '';
    gameReplyTarget = null;
    isGameMessageSpoiler = false;
  }

  function generateMockLobbies() {
    activeLobbies = [];
  }

  // Handle creating a custom session
  async function handleCreateLobby() {
    if (!activeGame) return;
    if (!(await requireWritableAuth())) return;
    if (!newLobbyTitle.trim() || !newLobbyDesc.trim()) {
      toast.show('Please fill in lobby title and description.', 'error');
      return;
    }

    const userProfile = auth.user;
    const lobbyId = `user-lobby-${Date.now()}`;
    const userAvatar = resolveAvatar(userProfile?.avatar, userProfile?.displayName, userProfile?.handle);
    const userName = userProfile?.displayName || userProfile?.handle || 'You';

    let newLobby: Lobby = {
      id: lobbyId,
      createdAt: new Date().toISOString(),
      gameId: activeGame.id,
      gameTitle: activeGame.title,
      gamePoster: activeGame.coverUrl,
      title: newLobbyTitle.trim(),
      description: newLobbyDesc.trim(),
      platform: newLobbyPlatform,
      hostName: userName,
      hostAvatar: userAvatar,
      currentPlayers: 1,
      maxPlayers: newLobbyMaxPlayers,
      micRequired: newLobbyMic,
      voiceLink: sanitizeVoiceLink(newLobbyVoice),
      members: [
        { name: userName, handle: userProfile?.handle || '', avatar: userAvatar, isReady: true, isHost: true, isUser: true, did: userProfile?.did }
      ],
      lobbyChat: []
    };

    try {
      newLobby = await persistLobby(newLobby);
    } catch (err) {
      toast.show(err instanceof Error ? err.message : 'Failed to create lobby', 'error');
      return;
    }
    activeLobbies = [newLobby, ...activeLobbies];
    userLobbyId = lobbyId;
    selectedLobby = newLobby;
    isUserReadyInLobby = true;
    isLobbyModalOpen = false;

    // Reset fields
    newLobbyTitle = '';
    newLobbyDesc = '';
    newLobbyPlatform = 'PC';
    newLobbyMaxPlayers = 4;
    newLobbyMic = true;
    newLobbyVoice = '';

    toast.show('Session lobby created!', 'success');
  }

  const lobbyExpiryLabel = $derived.by(() => {
    const hours = Math.round(LOBBY_EXPIRY_MS / (1000 * 60 * 60));
    return `${hours} hours`;
  });

  // Handle joining a lobby session
  async function handleJoinLobby(lobby: Lobby) {
    if (!auth.user) {
      goto('/login');
      return;
    }

    if (lobby.currentPlayers >= lobby.maxPlayers) {
      toast.show('This lobby is currently full.', 'error');
      return;
    }

    const userProfile = auth.user;
    const userAvatar = resolveAvatar(userProfile?.avatar, userProfile?.displayName, userProfile?.handle);
    const userName = userProfile?.displayName || userProfile?.handle || 'You';

    // Check if player is already in this lobby
    if (lobby.members.some(m => m.name === userName)) {
      selectedLobby = lobby;
      return;
    }

    // Add user to the members list
    const updatedMembers = [
      ...lobby.members,
      { name: userName, handle: userProfile?.handle || '', avatar: userAvatar, isReady: false, isHost: false, isUser: true, did: userProfile?.did }
    ];

    const now = new Date();
    const time = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const joinMsg: ChatMessage = {
      id: `system-${Date.now()}`,
      username: 'System',
      handle: '',
      avatar: buildAvatarFallback('System'),
      text: `@${userName} joined the lobby.`,
      timestamp: time,
      createdAt: now.toISOString()
    };

    let updatedLobby = {
      ...lobby,
      currentPlayers: lobby.currentPlayers + 1,
      members: updatedMembers,
      lobbyChat: [...lobby.lobbyChat, joinMsg]
    };

    updatedLobby = await persistLobby(updatedLobby);
    activeLobbies = activeLobbies.map(l => l.id === lobby.id ? updatedLobby : l);
    selectedLobby = updatedLobby;
    isUserReadyInLobby = false;
  }

  // Leave lobby session
  async function handleLeaveLobby() {
    if (!selectedLobby) return;

    const userProfile = auth.user;
    const userName = userProfile?.displayName || userProfile?.handle || 'You';

    const updatedMembers = selectedLobby.members.filter(m => m.name !== userName);
    const now = new Date();
    const time = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const leaveMsg: ChatMessage = {
      id: `system-leave-${Date.now()}`,
      username: 'System',
      handle: '',
      avatar: buildAvatarFallback('System'),
      text: `@${userName} left the lobby.`,
      timestamp: time,
      createdAt: now.toISOString()
    };

    let updatedLobby: Lobby;
    if (selectedLobby.id === userLobbyId) {
      // If user was host and left, assign new host if players left, otherwise delete
      if (updatedMembers.length === 0) {
        activeLobbies = activeLobbies.filter(l => l.id !== selectedLobby?.id);
        await deleteLobbyFromAppServer(selectedLobby);
        selectedLobby = null;
        userLobbyId = null;
        toast.show('Session lobby closed.', 'info');
        return;
      } else {
        // Assign first remaining player as host
        updatedMembers[0].isHost = true;
        updatedLobby = {
          ...selectedLobby,
          currentPlayers: selectedLobby.currentPlayers - 1,
          hostName: updatedMembers[0].name,
          hostAvatar: updatedMembers[0].avatar,
          members: updatedMembers,
          lobbyChat: [...selectedLobby.lobbyChat, leaveMsg]
        };
      }
    } else {
      updatedLobby = {
        ...selectedLobby,
        currentPlayers: selectedLobby.currentPlayers - 1,
        members: updatedMembers,
        lobbyChat: [...selectedLobby.lobbyChat, leaveMsg]
      };
    }

    try {
      updatedLobby = await persistLobby(updatedLobby);
    } catch (err) {
      toast.show(err instanceof Error ? err.message : 'Failed to sync lobby message', 'error');
      return;
    }
    activeLobbies = activeLobbies.map(l => l.id === selectedLobby?.id ? updatedLobby : l);
    selectedLobby = null;
    userLobbyId = null;
    toast.show('Left lobby session.', 'info');
  }

  // Toggle user ready state inside lobby
  async function handleToggleReady() {
    if (!selectedLobby) return;
    
    isUserReadyInLobby = !isUserReadyInLobby;
    const userProfile = auth.user;
    const userName = userProfile?.displayName || userProfile?.handle || 'You';

    const updatedMembers = selectedLobby.members.map(m => {
      if (m.name === userName) {
        return { ...m, isReady: isUserReadyInLobby };
      }
      return m;
    });

    let updatedLobby = {
      ...selectedLobby,
      members: updatedMembers
    };

    updatedLobby = await persistLobby(updatedLobby);
    activeLobbies = activeLobbies.map(l => l.id === selectedLobby?.id ? updatedLobby : l);
    selectedLobby = updatedLobby;
  }

  // Handle lobby coordinate chat messages
  async function handleSendLobbyMessage() {
    if (!lobbyChatText.trim() || !selectedLobby) return;
    if (!(await requireWritableAuth())) return;

    const userProfile = auth.user;
    const userAvatar = resolveAvatar(userProfile?.avatar, userProfile?.displayName, userProfile?.handle);
    const userName = userProfile?.displayName || userProfile?.handle || 'You';
    const now = new Date();
    const time = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    const msg: ChatMessage = {
      id: `lobby-msg-${Date.now()}`,
      username: userName,
      handle: userProfile?.handle || '',
      avatar: userAvatar,
      text: lobbyChatText.trim(),
      timestamp: time,
      createdAt: now.toISOString(),
      isUser: true,
      isSpoiler: isLobbyMessageSpoiler,
      replyTo: lobbyReplyTarget ? createReplyReference(lobbyReplyTarget) : undefined
    };

    let updatedLobby = {
      ...selectedLobby,
      lobbyChat: [...selectedLobby.lobbyChat, msg]
    };

    try {
      updatedLobby = await persistLobby(updatedLobby);
    } catch (err) {
      toast.show(err instanceof Error ? err.message : 'Failed to sync lobby message', 'error');
      return;
    }
    activeLobbies = activeLobbies.map(l => l.id === selectedLobby?.id ? updatedLobby : l);
    selectedLobby = updatedLobby;
    lobbyChatText = '';
    lobbyReplyTarget = null;
    isLobbyMessageSpoiler = false;
  }

  function normalizePlatformFilter(platform: string | undefined) {
    return normalizePlatformFilterHelper(platform);
  }

  function matchesLobbyPlatform(lobby: Lobby) {
    return lobbyPlatformFilter === 'all' || normalizePlatformFilter(lobby.platform) === lobbyPlatformFilter;
  }

  function getLobbyPlatformOptions(lobbies: Lobby[]) {
    return getLobbyPlatformOptionsHelper(lobbies).sort((a: string, b: string) => a.localeCompare(b));
  }

  const lobbyPlatformOptions = $derived.by(() => getLobbyPlatformOptions(activeLobbies));
  const filteredActiveLobbies = $derived.by(() => activeLobbies.filter(matchesLobbyPlatform));
  const activeLobbyPlayers = $derived(activeLobbies.reduce((total, lobby) => total + lobby.currentPlayers, 0));
  const activeLobbySlots = $derived(activeLobbies.reduce((total, lobby) => total + lobby.maxPlayers, 0));

  const currentGameLobbies = $derived.by(() => {
    if (!activeGame) return [];
    const currentGameId = activeGame.id;
    return activeLobbies.filter(l => String(l.gameId) === String(currentGameId));
  });
  const currentLobbyPlatformOptions = $derived.by(() => getLobbyPlatformOptions(currentGameLobbies));
  const currentLobbies = $derived.by(() => currentGameLobbies.filter(matchesLobbyPlatform));
  const currentLobbyPlayers = $derived(currentGameLobbies.reduce((total, lobby) => total + lobby.currentPlayers, 0));

  function isLobbyFull(lobby: Lobby) {
    return isLobbyFullHelper(lobby);
  }

  onDestroy(() => {
    clearTimeout(searchTimeout);
    if (lobbyRefreshInterval) clearInterval(lobbyRefreshInterval);
    if (gameChatRefreshInterval) clearInterval(gameChatRefreshInterval);
    if (documentPointerDownHandler) {
      document.removeEventListener('pointerdown', documentPointerDownHandler, true);
    }
    searchAbortController?.abort();
  });
</script>

<svelte:head>
  <title>Groups & Lobbies | skylog</title>
  <meta name="description" content="Find multiplayer lobbies, co-op sessions, and group chats with other gamers on skylog." />
</svelte:head>

<div class="w-full px-0 pt-4 sm:pt-6 pb-6 space-y-6 text-left">
  
  {#if !activeGame}
    <!-- Landing Dashboard View -->
    <div class="space-y-8" in:fade={{ duration: 200 }}>
      <!-- Premium Hero Banner -->
      <div class="relative rounded-2xl bg-[var(--color-base-surface)] border border-[var(--color-border)] shadow-sm py-4 px-5 sm:py-5 sm:px-8 flex flex-col items-center text-center">
        <!-- Ambient background glow -->
        <div class="absolute inset-0 rounded-2xl overflow-hidden pointer-events-none bg-gradient-to-b from-[var(--color-base-raised)] to-transparent opacity-50"></div>
        
        <div class="relative z-10 space-y-3 max-w-3xl w-full flex flex-col items-center">
          
          <!-- Hero Text -->
          <div class="space-y-1">
            <h1 class="font-sans font-extrabold text-[24px] sm:text-[28px] leading-[1.1] tracking-tight text-[var(--color-text-primary)]">
              Find your next squad instantly.
            </h1>
            <p class="font-sans text-[13.5px] leading-relaxed text-[var(--color-text-secondary)] mx-auto max-w-none sm:whitespace-nowrap">
              Search any game, drop into a live room, or join a platform lobby with players ready to start right now.
            </p>
          </div>

          <!-- Autocomplete search bar -->
          <div class="relative w-full max-w-xl group">
            <span class="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-[var(--color-text-tertiary)] text-[22px] group-focus-within:text-[var(--color-accent)] transition-colors">search</span>
            <input
              type="text"
              role="combobox"
              aria-autocomplete="list"
              aria-expanded={showSuggestions && searchResults.length > 0}
              aria-controls={suggestionsListId}
              aria-activedescendant={focusedSuggestionIndex >= 0 ? `${suggestionsListId}-${focusedSuggestionIndex}` : undefined}
              aria-label="Search game groups"
              bind:value={searchQuery}
              oninput={handleSearchInput}
              onkeydown={handleSearchKeydown}
              placeholder="Search for a game..."
              class="w-full bg-[var(--color-base-raised)] border border-[var(--color-border)] hover:border-[var(--color-border-strong)] focus:border-[var(--color-accent)] focus:bg-[var(--color-base-surface)] focus:ring-4 focus:ring-[var(--color-accent)]/10 rounded-[1rem] py-3 pl-12 pr-10 font-sans text-[14px] font-medium text-[var(--color-text-primary)] placeholder-[var(--color-text-tertiary)] outline-none transition-all shadow-sm"
            />
            {#if isSearching}
              <div class="absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin rounded-full border-2 border-[var(--color-text-tertiary)] border-t-[var(--color-accent)]"></div>
            {/if}

            <!-- Suggestions Dropdown -->
            {#if showSuggestions && searchResults.length > 0}
              <div id={suggestionsListId} role="listbox" class="absolute left-0 right-0 z-50 mt-2 overflow-hidden rounded-2xl border border-[var(--color-border)] bg-[var(--color-base-surface)] shadow-xl" transition:slide={{ duration: 150 }}>
                {#each searchResults as r, index (r.id)}
                  <button
                    id={`${suggestionsListId}-${index}`}
                    role="option"
                    type="button"
                    aria-selected={index === focusedSuggestionIndex}
                    onclick={() => loadGameGroup(r.id)}
                    onmouseenter={() => focusedSuggestionIndex = index}
                    class="flex w-full cursor-pointer items-center gap-3 border-b border-[var(--color-border)] px-4 py-3 text-left transition-colors last:border-b-0 hover:bg-[var(--color-base-raised)]"
                  >
                    {#if r.coverUrl}
                      <img src={getProxiedUrl(r.coverUrl)} alt="" class="h-11 w-8 flex-shrink-0 rounded-md border border-[var(--color-border)] object-cover shadow-sm" />
                    {:else}
                      <div class="flex h-11 w-8 flex-shrink-0 items-center justify-center rounded-md border border-[var(--color-border)] bg-[var(--color-base-sunken)]">
                        <span class="material-symbols-outlined text-[14px] text-[var(--color-text-tertiary)]">sports_esports</span>
                      </div>
                    {/if}
                    <div class="min-w-0">
                      <span class="block font-sans text-[13px] font-semibold text-[var(--color-text-primary)] truncate">{r.title}</span>
                      <span class="block font-mono text-[10px] text-[var(--color-text-secondary)]">{r.releaseYear ? r.releaseYear : 'Release N/A'}</span>
                    </div>
                  </button>
                {/each}
              </div>
            {/if}
          </div>
        </div>
      </div>

      <div class="grid grid-cols-1 gap-8 border-t border-white/10 pt-5 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)] xl:items-start">
        <!-- Lobby Finder Feed -->
        <div class="space-y-4 xl:order-1">
          <div class="flex flex-wrap items-end justify-between gap-4">
            <div class="space-y-1">
              <span class="font-mono text-[9px] uppercase tracking-[0.18em] text-zinc-100">Party Finder</span>
              <h2 class="font-sans text-[22px] font-bold uppercase tracking-[-0.06em] text-white">Multiplayer Lobbies</h2>
              <p class="font-sans text-[12px] leading-relaxed text-zinc-400">Lobbies automatically expire after {lobbyExpiryLabel}.</p>
            </div>
            <span class="rounded-full border border-white/10 bg-zinc-800 px-3 py-1.5 text-[12px] font-semibold uppercase tracking-wide text-zinc-400">
              Showing {filteredActiveLobbies.length}/{activeLobbies.length}
            </span>
          </div>

          {#if lobbyPlatformOptions.length > 0}
            <div class="flex gap-2 overflow-x-auto pb-1 hide-scrollbar" aria-label="Lobby platform filters">
              <button
                type="button"
                onclick={() => lobbyPlatformFilter = 'all'}
                class="shrink-0 rounded-full border px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide transition-colors {lobbyPlatformFilter === 'all' ? 'border-white/15/60 bg-indigo-500 text-white' : 'border-white/10 bg-zinc-800 text-zinc-400 hover:border-white/20 hover:text-white'}"
              >
                All
              </button>
              {#each lobbyPlatformOptions as platform}
                {@const platformValue = normalizePlatformFilter(platform)}
                <button
                  type="button"
                  onclick={() => lobbyPlatformFilter = platformValue}
                  class="shrink-0 rounded-full border px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide transition-colors {lobbyPlatformFilter === platformValue ? 'border-white/15/60 bg-indigo-500 text-white' : 'border-white/10 bg-zinc-800 text-zinc-400 hover:border-white/20 hover:text-white'}"
                >
                  {platform}
                </button>
              {/each}
            </div>
          {/if}

          {#if activeLobbies.length === 0}
            <div class="bg-zinc-900 border border-white/10 flex flex-col items-center justify-center rounded-[1.1rem] p-8 text-center">
              <span class="material-symbols-outlined mx-auto mb-3 block text-[32px] text-zinc-600">groups</span>
              <h3 class="font-sans text-[15px] font-bold uppercase tracking-tight text-white">No active lobbies yet</h3>
              <p class="mt-2 w-full max-w-md text-center font-sans text-[13px] leading-relaxed text-zinc-400">
                Search a game above, open its room, and host the first session for that community.
              </p>
            </div>
          {:else if filteredActiveLobbies.length === 0}
            <div class="bg-zinc-900 border border-white/10 rounded-[1.1rem] p-8 text-center">
              <span class="material-symbols-outlined mx-auto mb-3 block text-[32px] text-zinc-600">filter_alt_off</span>
              <h3 class="font-sans text-[15px] font-bold uppercase tracking-tight text-white">No matches for this platform</h3>
              <p class="mx-auto mt-2 max-w-sm font-sans text-[13px] leading-relaxed text-zinc-400">
                Switch platforms or choose All to see every active session.
              </p>
            </div>
          {:else}
            <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
              {#each filteredActiveLobbies as lobby (lobby.id)}
                <div class="surface-card group rounded-2xl border border-[var(--color-border)] bg-[var(--color-base-surface)] p-4 shadow-sm transition-all hover:border-[var(--color-border)] hover:shadow-md min-[460px]:flex min-[460px]:gap-5">
                  {#if lobby.gamePoster}
                    <img src={getProxiedUrl(lobby.gamePoster)} alt="" class="mb-4 h-28 w-20 shrink-0 rounded-xl border border-[var(--color-border)] bg-[var(--color-base-sunken)] object-cover shadow-sm min-[460px]:mb-0" />
                  {:else}
                    <div class="mb-4 flex h-28 w-20 shrink-0 items-center justify-center rounded-xl border border-[var(--color-border)] bg-[var(--color-base-sunken)] min-[460px]:mb-0">
                      <span class="material-symbols-outlined text-[24px] text-[var(--color-text-tertiary)]">sports_esports</span>
                    </div>
                  {/if}
                  <div class="flex min-w-0 flex-grow flex-col justify-between gap-4">
                    <div class="space-y-2.5">
                      <div class="flex items-start justify-between gap-3">
                        <div class="min-w-0">
                          <span class="block truncate font-sans text-[15px] font-bold leading-snug text-[var(--color-text-primary)]">{lobby.title}</span>
                          <span class="mt-0.5 block truncate font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-secondary)]">{lobby.gameTitle}</span>
                        </div>
                        <span class="shrink-0 rounded-full border border-[var(--color-border)] bg-[var(--color-base-raised)] px-2.5 py-1 font-mono text-[10px] font-semibold text-[var(--color-text-secondary)]">
                          {lobby.currentPlayers}/{lobby.maxPlayers}
                        </span>
                      </div>
                      <p class="line-clamp-2 font-sans text-[13px] leading-relaxed text-[var(--color-text-secondary)]">{lobby.description}</p>
                      <div class="h-1.5 overflow-hidden rounded-full bg-[var(--color-base-sunken)]">
                        <div class="h-full rounded-full bg-[var(--color-accent)] transition-all duration-300" style={`width: ${Math.min(100, Math.round((lobby.currentPlayers / lobby.maxPlayers) * 100))}%`}></div>
                      </div>
                    </div>

                    <div class="mt-2 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border)] pt-3">
                      <!-- Left side: Host -->
                      <div class="flex min-w-0 items-center gap-2.5 shrink-0 max-w-[40%]">
                        <img src={lobby.hostAvatar} alt={lobby.hostName} class="h-7 w-7 shrink-0 rounded-full border border-[var(--color-border)] object-cover shadow-sm" />
                        <div class="min-w-0 flex-1">
                          <span class="block truncate font-sans text-[12px] font-medium text-[var(--color-text-primary)]">{lobby.hostName}</span>
                          <span class="block font-mono text-[9px] uppercase tracking-wider text-[var(--color-text-tertiary)]">Host</span>
                        </div>
                      </div>

                      <!-- Right side: Platform + Join -->
                      <div class="flex items-center gap-2 shrink-0">
                        {#if lobby.micRequired}
                          <span class="material-symbols-outlined text-[16px] text-[var(--color-text-secondary)] shrink-0" title="Mic Required">mic</span>
                        {/if}
                        <span class="shrink-0 max-w-[100px] sm:max-w-[120px] truncate rounded-md border border-[var(--color-border)] bg-[var(--color-base-sunken)] px-2 py-1 font-mono text-[9px] uppercase tracking-wider text-[var(--color-text-secondary)]" title={lobby.platform}>{lobby.platform}</span>
                        <div class="flex items-center gap-2 shrink-0">
                          {#if isPrimaryAdminHandle(auth.user?.handle)}
                            {@const lobbyKey = lobby.uri || lobby.id}
                            <button
                              type="button"
                              onclick={() => adminDeleteLobby(lobbyKey)}
                              disabled={pendingAdminDeleteKey === `lobby:${lobbyKey}`}
                              class="shrink-0 rounded-full border border-rose-200 bg-rose-50 px-3 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-rose-600 transition-colors hover:border-rose-300 hover:bg-rose-100 disabled:opacity-50"
                            >
                              {pendingAdminDeleteKey === `lobby:${lobbyKey}` ? 'Deleting' : 'Delete'}
                            </button>
                          {/if}
                          <button
                            disabled={isLobbyFull(lobby)}
                            onclick={() => {
                              loadGameGroup(lobby.gameId).then(() => {
                                handleJoinLobby(lobby);
                              });
                            }}
                            class="shrink-0 rounded-full bg-[#0085ff] px-4 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-white transition-transform hover:scale-105 active:scale-95 disabled:cursor-not-allowed disabled:bg-[var(--color-base-sunken)] disabled:text-[var(--color-text-tertiary)] disabled:hover:scale-100 shadow-sm"
                            style="color: #ffffff;"
                          >
                            {isLobbyFull(lobby) ? 'Full' : 'Join'}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              {/each}
            </div>
          {/if}
        </div>

        <!-- Trending game groups -->
        <div class="space-y-4 xl:order-2">
          <div class="flex flex-wrap items-end justify-between gap-3">
            <div class="space-y-1">
              <span class="font-mono text-[9px] uppercase tracking-[0.18em] text-zinc-100">Jump In</span>
              <h2 class="font-sans text-[22px] font-bold uppercase tracking-[-0.06em] text-white">Active Game Groups</h2>
            </div>
            <span class="text-[12px] font-semibold uppercase tracking-wide text-zinc-400">{trendingGames.length} live rooms</span>
          </div>
          <div class="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-3 2xl:grid-cols-4">
            {#each trendingGames as tg}
              <button
                onclick={() => loadGameGroup(tg.id)}
                class="bg-zinc-900 border border-white/10 group relative flex h-full cursor-pointer flex-col overflow-hidden rounded-[1rem] text-left transition-all hover:-translate-y-1 hover:border-white/15/40 hover:shadow-xl"
              >
                <div class="relative aspect-[2/3] overflow-hidden border-b border-white/10 bg-zinc-900">
                  <img src={getProxiedUrl(tg.coverUrl)} alt="" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                  <div class="theme-media-overlay absolute inset-0 opacity-85"></div>
                  <span class="theme-media-badge absolute left-2 top-2 rounded-full px-2 py-0.5 font-mono text-[8px] uppercase tracking-wider">
                    Chat
                  </span>
                </div>
                <div class="flex flex-grow flex-col justify-between space-y-2 p-2.5">
                  <div class="space-y-0.5">
                    <span class="block truncate font-sans text-[13px] font-bold leading-tight text-white transition-colors group-hover:text-zinc-100">{tg.title}</span>
                    <div class="flex items-center gap-2">
                      <span class="theme-text-subtle text-[11px] font-semibold uppercase tracking-wide">{tg.releaseYear || 'TBA'}</span>
                      {#if tg.messageCount24h !== undefined}
                        <span class="text-zinc-600 font-mono text-[9px]">&bull;</span>
                        <span class="font-mono text-[9px] flex items-center gap-1 {tg.messageCount24h > 0 ? 'text-zinc-100' : 'text-zinc-400'}">
                          {#if tg.messageCount24h > 0}
                            <span class="w-1 h-1 rounded-full bg-emerald-400 animate-pulse"></span>
                          {:else}
                            <span class="w-1 h-1 rounded-full bg-zinc-600"></span>
                          {/if}
                          {tg.messageCount24h} msg{tg.messageCount24h === 1 ? '' : 's'}/24h
                        </span>
                      {/if}
                    </div>
                  </div>
                  <div class="flex items-center justify-between gap-2 border-t border-white/10 pt-2">
                    <span class="font-mono text-[9px] font-semibold uppercase tracking-wider text-zinc-100">Join group</span>
                    <span class="theme-text-subtle material-symbols-outlined text-[14px] transition-all duration-200 group-hover:translate-x-0.5 group-hover:text-zinc-100">arrow_forward</span>
                  </div>
                </div>
              </button>
            {/each}
          </div>
        </div>
      </div>
    </div>
  {:else}
    <!-- Active Chat Room View -->
    <div class="space-y-6" in:fade={{ duration: 200 }}>
      <!-- Top Panel: Game details -->
      <div class="bg-zinc-900 border border-white/10 shadow-sm relative overflow-hidden rounded-xl p-3 text-left sm:p-5">
        <div class="pointer-events-none absolute inset-0 bg-zinc-900"></div>
        <div class="relative z-10 flex gap-3 sm:gap-4">
        {#if activeGame.coverUrl}
          <img src={getProxiedUrl(activeGame.coverUrl)} alt="" class="h-24 w-16 shrink-0 rounded-lg border border-white/10 bg-zinc-900 object-cover shadow-md sm:h-28 sm:w-20" />
        {:else}
          <div class="flex h-24 w-16 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-zinc-900 shadow-md sm:h-28 sm:w-20">
            <span class="material-symbols-outlined text-[26px] text-zinc-600 sm:text-[32px]">sports_esports</span>
          </div>
        {/if}
        <div class="min-w-0 flex-grow space-y-3 sm:space-y-4">
          <div class="flex flex-col gap-3 min-[430px]:flex-row min-[430px]:items-start min-[430px]:justify-between">
            <div class="min-w-0">
              <span class="mb-1.5 inline-flex items-center gap-1.5 rounded-full border border-white/15/18 bg-indigo-500/8 px-2 py-0.5 font-mono text-[8px] uppercase tracking-wider text-zinc-100 sm:mb-2 sm:px-2.5 sm:py-1 sm:text-[9px]">
                <span class="material-symbols-outlined text-[13px]">forum</span>
                Game Lobby
              </span>
              <h2 class="font-sans text-[20px] font-extrabold uppercase leading-[0.95] tracking-[-0.06em] text-white sm:text-[30px]">{activeGame.title}</h2>
              <p class="mt-1 font-mono text-[9px] text-zinc-400 sm:text-[10px]">Release Year: <span class="font-semibold text-white">{activeGame.releaseYear || 'N/A'}</span></p>
            </div>
            <div class="flex items-center gap-2 shrink-0">
              <a
                href={getGameHref(activeGame)}
                class="flex items-center justify-center gap-1.5 rounded-full border border-white/15/20 bg-white/10 px-2.5 py-2 font-mono text-[8.5px] font-bold uppercase tracking-wider text-zinc-100 transition-all hover:border-white/15/60 hover:bg-white/10 sm:px-3 sm:text-[9px]"
              >
                <span class="material-symbols-outlined text-[15px]">sports_esports</span>
                Game Page
              </a>
            </div>
          </div>
          <div class="grid gap-3 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
            <div class="flex flex-wrap gap-2 sm:gap-4">
            {#if activeGame.genres && activeGame.genres.length > 0}
              <div class="space-y-1">
                <span class="block text-[11px] font-semibold uppercase tracking-wide text-zinc-400">Genres</span>
                <div class="flex flex-wrap gap-1">
                  {#each activeGame.genres as genre}
                    <span class="rounded-full border border-white/10 bg-black/25 px-1.5 py-0.5 font-mono text-[8px] uppercase text-zinc-400 sm:px-2 sm:text-[9px]">{genre}</span>
                  {/each}
                </div>
              </div>
            {/if}

            {#if activeGame.platforms && activeGame.platforms.length > 0}
              <div class="space-y-1">
                <span class="block text-[11px] font-semibold uppercase tracking-wide text-zinc-400">Platforms</span>
                <div class="flex flex-wrap gap-1">
                  {#each activeGame.platforms as platform}
                    <span class="rounded-full border border-white/10 bg-black/25 px-1.5 py-0.5 font-mono text-[8px] uppercase text-zinc-400 sm:px-2 sm:text-[9px]">{platform}</span>
                  {/each}
                </div>
              </div>
            {/if}
            </div>
            <div class="grid grid-cols-3 gap-1.5 sm:w-72 sm:gap-2">
              <div class="rounded-[0.8rem] border border-white/10 bg-black/20 p-2 sm:p-2.5 text-center">
                <span class="block font-mono text-[8px] uppercase tracking-wider text-zinc-400">Messages</span>
                <span class="font-sans text-[16px] font-bold text-white sm:text-[20px]">{chatMessages.length}</span>
              </div>
              <div class="rounded-[0.8rem] border border-white/10 bg-black/20 p-2 sm:p-2.5 text-center">
                <span class="block font-mono text-[8px] uppercase tracking-wider text-zinc-400">Lobbies</span>
                <span class="font-sans text-[16px] font-bold text-white sm:text-[20px]">{currentGameLobbies.length}</span>
              </div>
              <div class="rounded-[0.8rem] border border-white/10 bg-black/20 p-2 sm:p-2.5 text-center">
                <span class="block font-mono text-[8px] uppercase tracking-wider text-zinc-400">Players</span>
                <span class="font-sans text-[16px] font-bold text-white sm:text-[20px]">{currentLobbyPlayers}</span>
              </div>
            </div>
          </div>
        </div>
        </div>
      </div>

      <!-- Main Room Grid layout -->
      <div class="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">
        
        <!-- Center Panel: Chat interface (now 3 columns) -->
        <div class="lg:col-span-3 flex flex-col h-[min(58vh,38rem)] min-h-[22rem] overflow-hidden rounded-[1rem] border border-white/10 bg-[#11141b] shadow-xl sm:h-[min(68vh,42rem)] sm:min-h-[32rem]">
          <!-- Chat header -->
          <div class="flex items-center justify-between border-b border-white/10 bg-[#171a22] px-4 py-3">
            <div>
              <span class="block font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-300">Group Chat</span>
              <span class="block font-mono text-[8.5px] uppercase tracking-wider text-zinc-600">{chatMessages.length} messages</span>
            </div>
            <span class="rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2 py-0.5 font-mono text-[9px] uppercase text-emerald-400">Live</span>
          </div>

          <!-- Chat messages area -->
          <div
            bind:this={chatScrollContainer}
            class="flex-1 space-y-4 overflow-y-auto p-4"
          >
            {#if chatMessages.length === 0}
              <div class="flex h-full flex-col items-center justify-center px-4 text-center">
                <span class="material-symbols-outlined mb-3 text-[34px] text-zinc-700">forum</span>
                <h3 class="font-sans text-[14px] font-bold uppercase tracking-tight text-white">Start the room</h3>
                <p class="mt-1 max-w-xs font-sans text-[12px] leading-relaxed text-zinc-400">
                  Send the first message, ask for help, or call out what platform you are playing on.
                </p>
              </div>
            {:else}
              {#each chatMessages as msg (msg.id)}
              <div id={`chat-message-${msg.id}`} class="group/message flex gap-3 items-start text-left scroll-mt-20" in:fade={{ duration: 150 }}>
                {#if msg.handle}
                  <a href="/profile/{msg.handle}" class="hover:opacity-80 transition-opacity shrink-0 mt-0.5">
                    <img src={msg.avatar} alt={msg.username} class="w-8 h-8 rounded-full border border-white/10 object-cover" />
                  </a>
                {:else}
                  <img src={msg.avatar} alt={msg.username} class="w-8 h-8 rounded-full border border-white/10 object-cover shrink-0 mt-0.5" />
                {/if}
                <div class="max-w-[min(34rem,calc(100%-3.5rem))] space-y-1">
                  <div class="flex items-baseline gap-2">
                    {#if msg.handle}
                      <a href="/profile/{msg.handle}" class="font-sans text-[11px] font-bold hover:text-purple-400 hover:underline transition-colors {msg.isUser ? 'text-zinc-100' : 'text-white'}">
                        {msg.username}
                      </a>
                    {:else}
                      <span class="font-sans text-[11px] font-bold {msg.isUser ? 'text-zinc-100' : 'text-white'}">{msg.username}</span>
                    {/if}
                    <span class="font-mono text-[8px] text-zinc-400">{msg.timestamp}</span>
                  </div>
                  <div class="rounded-[0.9rem] p-3 font-sans text-[12px] leading-relaxed text-[#e5e2e1]
                    {msg.isUser ? 'bg-white/10 border border-white/15/22' : 'bg-zinc-800 border border-white/10'}"
                  >
                    {#if msg.replyTo}
                      {@const replyTo = msg.replyTo}
                      {@const repliedMessage = findGameReplyMessage(replyTo.id)}
                      <button
                        type="button"
                        onclick={() => scrollChatMessageIntoView(replyTo.id)}
                        class="mb-2 block w-full rounded-lg border-l-2 border-white/15 bg-black/25 px-2 py-1.5 text-left transition-colors hover:bg-black/40"
                      >
                        <span class="block font-mono text-[8.5px] uppercase tracking-wider text-zinc-100">
                          Replying to {replyTo.username}
                        </span>
                        <span class="block truncate text-[10.5px] leading-snug text-zinc-400">
                          {repliedMessage ? getReplyPreviewText(repliedMessage) : getReplyPreviewText(replyTo)}
                        </span>
                      </button>
                    {/if}
                    {#if msg.isSpoiler && !revealedChatSpoilers.has(msg.id)}
                      <button
                        type="button"
                        onclick={() => toggleChatSpoilerReveal(msg.id)}
                        class="flex w-full items-center gap-2 rounded-lg border border-amber-500/25 bg-white/10 px-2 py-1.5 text-left text-[12px] font-semibold uppercase tracking-wide text-amber-300"
                      >
                        <span class="material-symbols-outlined text-[14px]">visibility_off</span>
                        Spoiler message. Tap to reveal.
                      </button>
                    {:else}
                      {msg.text}
                    {/if}
                  </div>
                </div>
                <button
                  type="button"
                  onclick={() => gameReplyTarget = msg}
                  class="mt-8 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/10 bg-black/20 text-zinc-400 opacity-100 transition-all hover:border-white/15/50 hover:text-white sm:opacity-0 sm:group-hover/message:opacity-100 sm:focus:opacity-100"
                  title="Reply"
                  aria-label={`Reply to ${msg.username}`}
                >
                  <span class="material-symbols-outlined text-[15px]">reply</span>
                </button>
                {#if !auth.user || auth.user.handle !== msg.handle}
                  <button
                    type="button"
                    onclick={() => openReportModalForGroupMessage(msg)}
                    class="mt-8 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/10 bg-black/20 text-zinc-400 opacity-100 transition-all hover:border-rose-500/50 hover:text-rose-400 sm:opacity-0 sm:group-hover/message:opacity-100 sm:focus:opacity-100"
                    title="Report Message"
                    aria-label={`Report message by ${msg.username}`}
                  >
                    <span class="material-symbols-outlined text-[15px]">flag</span>
                  </button>
                {/if}
                {#if isPrimaryAdminHandle(auth.user?.handle)}
                  <button
                    type="button"
                    onclick={() => activeGame && adminDeleteGameChatMessage(activeGame.id, msg.id)}
                    disabled={pendingAdminDeleteKey === `game:${activeGame?.id}:${msg.id}`}
                    class="mt-8 flex h-8 min-w-[4.75rem] shrink-0 items-center justify-center rounded-full border border-rose-500/25 bg-rose-500/10 px-3 text-[9px] font-mono uppercase tracking-[0.18em] text-rose-300 opacity-100 transition-all hover:border-rose-400/50 hover:text-white sm:opacity-0 sm:group-hover/message:opacity-100 sm:focus:opacity-100 disabled:opacity-50"
                  >
                    {pendingAdminDeleteKey === `game:${activeGame?.id}:${msg.id}` ? 'Deleting' : 'Delete'}
                  </button>
                {/if}
              </div>
              {/each}
            {/if}
          </div>

          <!-- Chat input footer -->
          <div class="border-t border-white/10 bg-[#171a22] p-3">
            {#if gameReplyTarget}
              <div class="mb-2 flex items-center justify-between gap-3 rounded-lg border border-purple-500/20 bg-purple-950/20 px-3 py-2">
                <div class="min-w-0 border-l-2 border-white/15 pl-2">
                  <span class="block font-mono text-[8.5px] uppercase tracking-wider text-zinc-100">Replying to {gameReplyTarget.username}</span>
                  <span class="block truncate font-sans text-[11px] text-zinc-400">{getReplyPreviewText(gameReplyTarget)}</span>
                </div>
                <button
                  type="button"
                  onclick={() => gameReplyTarget = null}
                  class="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-white"
                  title="Cancel reply"
                  aria-label="Cancel reply"
                >
                  <span class="material-symbols-outlined text-[15px]">close</span>
                </button>
              </div>
            {/if}
            <form onsubmit={(e) => { e.preventDefault(); handleSendMessage(); }} class="flex gap-2">
              <input
                type="text"
                bind:value={currentMessageText}
                placeholder="Message the room..."
                class="min-w-0 flex-grow rounded-full border border-white/10 bg-zinc-800 px-4 py-3 font-sans text-[12.5px] text-white placeholder-zinc-600 transition-colors focus:outline-none"
              />
              <button
                type="submit"
                disabled={!currentMessageText.trim()}
                class="shrink-0 rounded-full bg-indigo-500 px-4 py-3 font-mono text-[10px] font-bold uppercase tracking-widest text-white transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-50 sm:px-5"
              >
                Send
              </button>
            </form>
            <label class="mt-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-zinc-400">
              <input type="checkbox" bind:checked={isGameMessageSpoiler} class="accent-[#2374e1]" />
              Mark as spoiler
            </label>
          </div>
        </div>

        <!-- Right Panel: Active Lobbies & Finder -->
        <div class="lg:col-span-1 space-y-4">
          <div class="space-y-4 rounded-[1rem] border border-white/10 bg-[#151821] p-4 text-left shadow-sm">
            <div class="flex items-center justify-between border-b border-white/10 pb-3">
              <div>
                <span class="block font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-300">Party Lobbies</span>
                <span class="block font-mono text-[8.5px] uppercase tracking-wider text-zinc-600">{currentLobbies.length} visible</span>
              </div>
              <button
                onclick={() => {
                  if (!auth.user) {
                    goto('/login');
                  } else {
                    isLobbyModalOpen = true;
                  }
                }}
                class="rounded-full bg-indigo-500 px-3 py-2 font-mono text-[9px] font-bold uppercase tracking-wider text-white transition-colors hover:bg-white"
              >
                Host
              </button>
            </div>
            {#if currentLobbyPlatformOptions.length > 0}
              <div class="flex gap-2 overflow-x-auto pb-1 hide-scrollbar" aria-label="Current game lobby platform filters">
                <button
                  type="button"
                  onclick={() => lobbyPlatformFilter = 'all'}
                  class="shrink-0 rounded-full border px-2.5 py-1.5 font-mono text-[8.5px] uppercase tracking-wider transition-colors {lobbyPlatformFilter === 'all' ? 'border-white/15/60 bg-indigo-500 text-white' : 'border-white/10 bg-zinc-800 text-zinc-400 hover:text-white'}"
                >
                  All
                </button>
                {#each currentLobbyPlatformOptions as platform}
                  {@const platformValue = normalizePlatformFilter(platform)}
                  <button
                    type="button"
                    onclick={() => lobbyPlatformFilter = platformValue}
                    class="shrink-0 rounded-full border px-2.5 py-1.5 font-mono text-[8.5px] uppercase tracking-wider transition-colors {lobbyPlatformFilter === platformValue ? 'border-white/15/60 bg-indigo-500 text-white' : 'border-white/10 bg-zinc-800 text-zinc-400 hover:text-white'}"
                  >
                    {platform}
                  </button>
                {/each}
              </div>
            {/if}

            <!-- List game specific lobbies -->
            {#if currentGameLobbies.length === 0}
              <div class="rounded-[0.9rem] border border-dashed border-white/10 bg-black/15 px-4 py-10 text-center">
                <span class="material-symbols-outlined mx-auto mb-2 block text-[28px] text-zinc-600">add_circle</span>
                <p class="font-sans text-[12px] leading-relaxed text-zinc-400">No lobbies for this game yet. Host one and it appears here.</p>
              </div>
            {:else if currentLobbies.length === 0}
              <div class="rounded-[0.9rem] border border-dashed border-white/10 bg-black/15 px-4 py-10 text-center">
                <span class="material-symbols-outlined mx-auto mb-2 block text-[28px] text-zinc-600">filter_alt_off</span>
                <p class="font-sans text-[12px] leading-relaxed text-zinc-400">No lobbies match this platform.</p>
              </div>
            {:else}
              <div class="space-y-3 max-h-[50vh] overflow-y-auto pr-1">
                {#each currentLobbies as lobby (lobby.id)}
                  <div class="space-y-3 rounded-[0.9rem] border border-white/10 bg-black/20 p-3">
                    <div class="flex items-start justify-between gap-2">
                      <span class="truncate font-sans text-[12px] font-bold leading-tight text-white">{lobby.title}</span>
                      <span class="shrink-0 rounded-full border border-white/15/20 bg-white/10 px-2 py-0.5 font-mono text-[9px] text-zinc-100">
                        {lobby.currentPlayers}/{lobby.maxPlayers}
                      </span>
                    </div>
                    <p class="line-clamp-2 font-sans text-[11px] leading-relaxed text-zinc-400">{lobby.description}</p>
                    <div class="h-1.5 overflow-hidden rounded-full bg-black/40">
                      <div class="h-full rounded-full bg-indigo-500" style={`width: ${Math.min(100, Math.round((lobby.currentPlayers / lobby.maxPlayers) * 100))}%`}></div>
                    </div>
                    
                      <div class="flex items-center justify-between border-t border-white/10 pt-2 text-[9px] text-zinc-400">
                        <span class="rounded-full border border-white/10 bg-zinc-800 px-2 py-1 font-mono uppercase tracking-wider">{lobby.platform}</span>
                        <div class="flex items-center gap-2">
                          {#if isPrimaryAdminHandle(auth.user?.handle)}
                            {@const lobbyKey = lobby.uri || lobby.id}
                            <button
                              type="button"
                              onclick={() => adminDeleteLobby(lobbyKey)}
                              disabled={pendingAdminDeleteKey === `lobby:${lobbyKey}`}
                              class="font-mono font-semibold uppercase tracking-wider text-rose-300 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              {pendingAdminDeleteKey === `lobby:${lobbyKey}` ? 'Deleting' : 'Delete'}
                            </button>
                          {/if}
                          <button
                            disabled={isLobbyFull(lobby)}
                            onclick={() => handleJoinLobby(lobby)}
                            class="font-mono font-semibold uppercase tracking-wider text-zinc-100 hover:text-white disabled:cursor-not-allowed disabled:text-zinc-600"
                          >
                            {isLobbyFull(lobby) ? 'Full' : 'Join Party'}
                          </button>
                        </div>
                      </div>
                    </div>
                  {/each}
                </div>
            {/if}
          </div>
        </div>

      </div>
    </div>
  {/if}

</div>

<SelectedLobbyModal
  {selectedLobby}
  selectedLobbyKey={selectedLobby ? selectedLobby.uri || selectedLobby.id : ''}
  bind:lobbyChatScrollContainer
  bind:lobbyChatText
  bind:lobbyReplyTarget
  bind:isLobbyMessageSpoiler
  {isUserReadyInLobby}
  {revealedChatSpoilers}
  {pendingAdminDeleteKey}
  isAdmin={isPrimaryAdminHandle(auth.user?.handle)}
  onClose={() => selectedLobby = null}
  onLeave={handleLeaveLobby}
  onToggleReady={handleToggleReady}
  onDeleteLobby={adminDeleteLobby}
  onDeleteLobbyMessage={adminDeleteLobbyMessage}
  onReplySelect={(message) => lobbyReplyTarget = message}
  onSendLobbyMessage={handleSendLobbyMessage}
  onToggleSpoilerReveal={toggleChatSpoilerReveal}
  onScrollToMessage={scrollChatMessageIntoView}
  {findLobbyReplyMessage}
  {getReplyPreviewText}
  onReportMessage={openReportModalForGroupMessage}
/>

<HostLobbyModal
  isOpen={isLobbyModalOpen}
  bind:newLobbyTitle
  bind:newLobbyDesc
  bind:newLobbyPlatform
  bind:newLobbyMaxPlayers
  bind:newLobbyMic
  bind:newLobbyVoice
  gamePlatforms={activeGame?.platforms || []}
  onClose={() => isLobbyModalOpen = false}
  onCreate={handleCreateLobby}
/>

<ReportModal
  bind:isOpen={isReportModalOpen}
  subjectType={reportSubjectType}
  subjectId={reportSubjectId}
  reportedUserDid={reportReportedUserDid}
  onClose={() => isReportModalOpen = false}
/>

<style>
  /* Material symbols configuration */
  .material-symbols-outlined {
    font-variation-settings:
      'FILL' 0,
      'wght' 400,
      'GRAD' 0,
      'opsz' 20
  }
</style>




