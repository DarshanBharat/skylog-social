import { buildAvatarFallback } from '$lib/avatar';
import { SKYLOG_COLLECTIONS } from '$lib/atproto/collections';
import {
  filterExpiredLobbies,
  getLobbyCreatedAtTimestamp,
  sanitizeVoiceLink
} from '$lib/lobbies';
import type { ChatMessage, Lobby, ReplyTarget } from './types';

export function isLegacyMockChat(messages: ChatMessage[]) {
  if (!messages.length) return false;
  const mockHandles = new Set([
    'jay.bsky.social',
    'pfrazee.com',
    'dholms.xyz',
    'alice.bsky.social',
    'why.bsky.social',
    'gavin.bsky.social',
    'rose.bsky.social',
    'charlie.bsky.social'
  ]);
  return messages.every(
    (message) =>
      (!message.isUser && typeof message.id === 'string' && message.id.startsWith('mock-')) ||
      (!message.isUser && mockHandles.has(message.handle))
  );
}

export function mergeMessages(local: ChatMessage[], remote: ChatMessage[], currentHandle?: string) {
  const byId = new Map<string, ChatMessage>();
  [...local, ...remote].forEach((message) => {
    byId.set(message.id, {
      ...message,
      isUser: Boolean(currentHandle && message.handle === currentHandle)
    });
  });
  return Array.from(byId.values());
}

export function createReplyReference(message: ChatMessage) {
  return {
    id: message.id,
    username: message.username,
    handle: message.handle,
    text: message.text
  };
}

export function getReplyPreviewText(message: ChatMessage | ReplyTarget) {
  return message.text.length > 90 ? `${message.text.slice(0, 90)}...` : message.text;
}

export function parseAtUri(uri: string | undefined) {
  if (!uri?.startsWith('at://')) return null;
  const [repo, collection, rkey] = uri.replace('at://', '').split('/');
  if (!repo || !collection || !rkey) return null;
  return { repo, collection, rkey };
}

export function recordToLobby(record: any, normalizeLobby: (lobby: Lobby) => Lobby): Lobby | null {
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

export function lobbyToRecord(lobby: Lobby) {
  const updatedAt = new Date().toISOString();
  return {
    $type: SKYLOG_COLLECTIONS.groupLobby,
    gameId: String(lobby.gameId),
    gameTitle: lobby.gameTitle,
    gamePoster: lobby.gamePoster || undefined,
    title: lobby.title,
    description: lobby.description || undefined,
    platform: lobby.platform,
    hostName: lobby.hostName,
    hostAvatar: lobby.hostAvatar,
    currentPlayers: lobby.members.length,
    maxPlayers: lobby.maxPlayers,
    micRequired: lobby.micRequired,
    voiceLink: sanitizeVoiceLink(lobby.voiceLink),
    visibility: 'public',
    status: lobby.members.length >= lobby.maxPlayers ? 'full' : 'open',
    members: lobby.members.map(({ name, handle, avatar, isReady, isHost, did }) => ({
      name,
      handle,
      avatar,
      isReady,
      isHost,
      did
    })),
    createdAt: lobby.createdAt || updatedAt,
    updatedAt
  };
}

export function mergeLobbies(
  local: Lobby[],
  remote: Lobby[],
  normalizeLobby: (lobby: Lobby) => Lobby
) {
  const byKey = new Map<string, Lobby>();
  [...local, ...remote].forEach((lobby) => {
    const normalized = normalizeLobby(lobby);
    if (normalized.id) {
      byKey.set(normalized.id, normalized);
    }
  });
  return filterExpiredLobbies(Array.from(byKey.values())).sort((a, b) => {
    const aTime = getLobbyCreatedAtTimestamp(a) || 0;
    const bTime = getLobbyCreatedAtTimestamp(b) || 0;
    return bTime - aTime;
  });
}

export function getProxiedUrl(url: string | undefined | null) {
  if (!url) return '';
  if (url.startsWith('data:')) return url;
  if (url.includes('/api/proxy/image')) return url;
  return `/api/proxy/image?url=${encodeURIComponent(url)}`;
}

export function normalizePlatformFilter(platform: string | undefined) {
  return (platform || 'Unknown').trim().toLowerCase();
}

export function getLobbyPlatformOptions(lobbies: Lobby[]) {
  return Array.from(
    new Map(
      lobbies
        .map((lobby) => (lobby.platform || 'Unknown').trim())
        .filter(Boolean)
        .map((platform) => [platform.toLowerCase(), platform])
    ).values()
  );
}

export function isLobbyFull(lobby: Lobby) {
  return lobby.currentPlayers >= lobby.maxPlayers;
}
