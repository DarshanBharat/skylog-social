import { buildAvatarFallback } from '$lib/avatar';
import { formatIGDBGame, getGameBySlug, getGamesByIds, searchGames } from '$lib/igdb/igdbClient';
import {
  filterExpiredLobbies,
  getLobbyCreatedAtTimestamp,
  sanitizeVoiceLink
} from '$lib/lobbies';
import { listGroupChatMessages, readGroupChatStore, readLobbyStore } from '$lib/server/adminContentStore';
import { loadPopularGames } from '$lib/server/igdbData';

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

function normalizeChatMessage(message: Partial<ChatMessage>): ChatMessage {
  const username = message.username || message.handle || 'Unknown user';
  const handle = message.handle || '';
  return {
    id: String(message.id || ''),
    username,
    handle,
    avatar: message.avatar || buildAvatarFallback(username, handle),
    text: message.text || '',
    timestamp: message.timestamp || new Date().toISOString(),
    createdAt: message.createdAt,
    isUser: false,
    isSpoiler: Boolean(message.isSpoiler),
    did: message.did,
    replyTo: message.replyTo
      ? {
          id: message.replyTo.id,
          username: message.replyTo.username,
          handle: message.replyTo.handle,
          text: message.replyTo.text
        }
      : undefined
  };
}

function getMessageTimestampMs(message: any): number {
  if (message.createdAt) {
    const t = Date.parse(message.createdAt);
    if (!isNaN(t)) return t;
  }
  if (message.timestamp) {
    const t = Date.parse(message.timestamp);
    if (!isNaN(t)) return t;
  }
  // Fallback: extract millisecond timestamp from id (e.g. user-1717316719123)
  const match = String(message.id || '').match(/\d{12,14}/);
  if (match) {
    const ms = parseInt(match[0], 10);
    if (ms > 1000000000000 && ms < 3000000000000) { // sanity check
      return ms;
    }
  }
  return 0; // Unknown or ancient
}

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
  members: {
    name: string;
    handle: string;
    avatar: string;
    isReady: boolean;
    isHost: boolean;
    isUser?: boolean;
  }[];
  lobbyChat: ChatMessage[];
}

function parseAtUri(uri: string | undefined) {
  if (!uri?.startsWith('at://')) return null;
  const [repo, collection, rkey] = uri.replace('at://', '').split('/');
  if (!repo || !collection || !rkey) return null;
  return { repo, collection, rkey };
}

function normalizeLobby(lobby: Lobby): Lobby {
  const currentPlayers = lobby.members?.length || lobby.currentPlayers || 0;
  return {
    ...lobby,
    currentPlayers,
    members: (lobby.members || []).map((member) => ({
      ...member,
      isUser: false
    })),
    lobbyChat: (lobby.lobbyChat || []).map((message) => normalizeChatMessage(message))
  };
}

function localLobbyToLobby(lobby: Record<string, any>): Lobby | null {
  const gameId = String(lobby.gameId || '').trim();
  const title = String(lobby.title || '').trim();
  if (!gameId || !title) return null;

  const members = Array.isArray(lobby.members) ? lobby.members : [];
  const lobbyChat = Array.isArray(lobby.lobbyChat) ? lobby.lobbyChat : [];

  return normalizeLobby({
    id: String(lobby.id || lobby.uri || ''),
    uri: typeof lobby.uri === 'string' ? lobby.uri : undefined,
    cid: typeof lobby.cid === 'string' ? lobby.cid : undefined,
    repo: typeof lobby.repo === 'string' ? lobby.repo : undefined,
    rkey: typeof lobby.rkey === 'string' ? lobby.rkey : undefined,
    createdAt: typeof lobby.createdAt === 'string' ? lobby.createdAt : undefined,
    updatedAt: typeof lobby.updatedAt === 'string' ? lobby.updatedAt : undefined,
    gameId,
    gameTitle: String(lobby.gameTitle || 'Unknown Game'),
    gamePoster: String(lobby.gamePoster || ''),
    title,
    description: String(lobby.description || ''),
    platform: String(lobby.platform || 'Crossplay'),
    hostName: String(lobby.hostName || members.find((member: any) => member?.isHost)?.name || 'Host'),
    hostAvatar:
      String(lobby.hostAvatar || members.find((member: any) => member?.isHost)?.avatar || '') ||
      buildAvatarFallback('Host'),
    currentPlayers: Number(lobby.currentPlayers || members.length || 0),
    maxPlayers: Number(lobby.maxPlayers || 4),
    micRequired: Boolean(lobby.micRequired),
    voiceLink: sanitizeVoiceLink(lobby.voiceLink),
    members: members.map((member: any) => ({
      name: String(member?.name || 'Unknown user'),
      handle: String(member?.handle || ''),
      avatar:
        typeof member?.avatar === 'string' && member.avatar
          ? member.avatar
          : buildAvatarFallback(
              String(member?.name || 'Unknown user'),
              String(member?.handle || '')
            ),
      isReady: Boolean(member?.isReady),
      isHost: Boolean(member?.isHost),
      isUser: false
    })),
    lobbyChat: lobbyChat.map((message: any) => normalizeChatMessage(message))
  });
}

function recordToLobby(record: any): Lobby | null {
  const value = record?.value;
  if (!value?.gameId || !value?.gameTitle || !value?.title) return null;
  const uri = String(record.uri || '');
  const parsed = parseAtUri(uri);
  const members = Array.isArray(value.members) ? value.members : [];
  const lobbyChat = Array.isArray(value.lobbyChat) ? value.lobbyChat : [];

  return normalizeLobby({
    id: uri || `remote-lobby-${value.gameId}-${value.createdAt || Date.now()}`,
    uri,
    cid: record.cid || '',
    repo: parsed?.repo,
    rkey: parsed?.rkey,
    createdAt: typeof value.createdAt === 'string' ? value.createdAt : undefined,
    updatedAt: typeof value.updatedAt === 'string' ? value.updatedAt : undefined,
    gameId: String(value.gameId),
    gameTitle: value.gameTitle || 'Unknown Game',
    gamePoster: value.gamePoster || '',
    title: value.title || 'Untitled Lobby',
    description: value.description || '',
    platform: value.platform || 'Crossplay',
    hostName: value.hostName || members.find((member: any) => member?.isHost)?.name || 'Host',
    hostAvatar:
      value.hostAvatar ||
      members.find((member: any) => member?.isHost)?.avatar ||
      buildAvatarFallback('Host'),
    currentPlayers: Number(value.currentPlayers || members.length || 1),
    maxPlayers: Number(value.maxPlayers || 4),
    micRequired: Boolean(value.micRequired),
    voiceLink: sanitizeVoiceLink(value.voiceLink),
    members,
    lobbyChat
  });
}

function mergeLobbies(local: Lobby[], remote: Lobby[]) {
  const byKey = new Map<string, Lobby>();
  [...local, ...remote].forEach((lobby) => {
    const normalized = normalizeLobby(lobby);
    byKey.set(normalized.uri || normalized.id, normalized);
  });

  return filterExpiredLobbies(Array.from(byKey.values())).sort((a, b) => {
    const aTime = getLobbyCreatedAtTimestamp(a) || 0;
    const bTime = getLobbyCreatedAtTimestamp(b) || 0;
    return bTime - aTime;
  });
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, fallback: T): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((resolve) => setTimeout(() => resolve(fallback), timeoutMs))
  ]);
}

function getNumericIGDBId(value: string) {
  const clean = value.startsWith('igdb-') ? value.replace('igdb-', '') : value;
  const numericId = parseInt(clean, 10);
  return Number.isFinite(numericId) ? numericId : null;
}

async function resolveInitialGame(gameKey: string) {
  if (!gameKey) return null;

  const numericGameId = getNumericIGDBId(gameKey);
  if (numericGameId !== null) {
    return getGamesByIds([numericGameId])
      .then((games) => (games.length > 0 ? formatIGDBGame(games[0]) : null))
      .catch(() => null);
  }

  const decodedKey = decodeURIComponent(gameKey).trim();
  if (!decodedKey) return null;

  const slugMatch = await getGameBySlug(decodedKey)
    .then((games) => (games.length > 0 ? formatIGDBGame(games[0]) : null))
    .catch(() => null);
  if (slugMatch) return slugMatch;

  return searchGames(decodedKey.replace(/-/g, ' '), 1)
    .then((games) => (games.length > 0 ? formatIGDBGame(games[0]) : null))
    .catch(() => null);
}

export async function loadGroupsPageData(url: URL, request: Request) {
  const gameParam = url.searchParams.get('game')?.trim() || '';
  const legacyGameId = url.searchParams.get('gameId')?.trim() || '';
  const requestedGame = gameParam || legacyGameId;
  const shouldResolveInitialGame = Boolean(legacyGameId);

  const [chatStore, initialGame, appLobbies] =
    await Promise.all([
      readGroupChatStore().catch(() => ({} as Record<string, ChatMessage[]>)),
      shouldResolveInitialGame ? withTimeout(resolveInitialGame(requestedGame), 3500, null) : Promise.resolve(null),
      readLobbyStore().catch(() => [])
    ]);
  const initialChatMessages = initialGame
    ? await listGroupChatMessages(initialGame.id).catch(() => [])
    : [];

  // Determine top 6 active games by message count in the last 24 hours
  const oneDayAgo = Date.now() - 24 * 60 * 60 * 1000;
  const activeGroupEntries = Object.entries(chatStore || {})
    .map(([id, messages]) => {
      const cleanId = id.startsWith('igdb-') ? id.replace('igdb-', '') : id;
      const numericId = parseInt(cleanId, 10);
      
      const count = Array.isArray(messages) ? messages.length : 0;
      const count24h = Array.isArray(messages)
        ? messages.filter((msg) => getMessageTimestampMs(msg) >= oneDayAgo).length
        : 0;

      return {
        id,
        numericId,
        count,
        count24h
      };
    })
    .filter((g) => Number.isInteger(g.numericId) && g.count > 0)
    .sort((a, b) => {
      if (b.count24h !== a.count24h) {
        return b.count24h - a.count24h;
      }
      return b.count - a.count; // Tie-breaker: total count
    });

  const topActiveIds = activeGroupEntries.slice(0, 6).map((g) => g.numericId);

  let trendingGames: any[] = [];
  if (topActiveIds.length > 0) {
    try {
      const resolvedGames = await getGamesByIds(topActiveIds);
      const resolvedMap = new Map(resolvedGames.map((g: any) => [g.id, formatIGDBGame(g)]));
      const countMap = new Map(activeGroupEntries.map(g => [g.numericId, g.count24h]));

      trendingGames = topActiveIds
        .map((id) => {
          const game = resolvedMap.get(id);
          if (game) {
            return {
              ...game,
              messageCount24h: countMap.get(id) || 0
            };
          }
          return null;
        })
        .filter((g): g is NonNullable<typeof g> => !!g);
    } catch (err) {
      console.error('Failed to load active group games:', err);
    }
  }

  // Fallback to popular games if we have fewer than 6
  if (trendingGames.length < 6) {
    const fallbackGames = await withTimeout(loadPopularGames(12, 'Recent Releases'), 3500, []).catch(() => []);
    const currentIds = new Set(trendingGames.map((g) => g.id));
    for (const game of fallbackGames) {
      if (trendingGames.length >= 6) break;
      if (!currentIds.has(game.id)) {
        trendingGames.push({
          ...game,
          messageCount24h: 0
        });
      }
    }
  }

  const initialLobbies = mergeLobbies(
    Array.isArray(appLobbies)
      ? (appLobbies.map(localLobbyToLobby).filter(Boolean) as Lobby[])
      : [],
    []
  );

  return {
    initialGame,
    trendingGames,
    initialLobbies,
    hasInitialLobbies: initialLobbies.length > 0,
    initialChatMessages: Array.isArray(initialChatMessages)
      ? initialChatMessages.map((message) => normalizeChatMessage(message))
      : [],
    hasInitialChatMessages: Array.isArray(initialChatMessages)
  };
}
