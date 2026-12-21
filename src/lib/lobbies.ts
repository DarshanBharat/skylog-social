import { sanitizeWebUrl } from '$lib/urlSecurity';

const SIX_HOURS_MS = 1000 * 60 * 60 * 6;

type LobbyTimestampSource = {
  createdAt?: unknown;
  updatedAt?: unknown;
  id?: unknown;
};

function parseTimestamp(value: unknown) {
  if (typeof value !== 'string' || !value.trim()) return null;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? timestamp : null;
}

function parseTimestampFromId(value: unknown) {
  if (typeof value !== 'string' || !value.trim()) return null;
  const match = value.match(/\d{10,}/);
  if (!match) return null;
  const timestamp = Number(match[0]);
  return Number.isFinite(timestamp) ? timestamp : null;
}

export function getLobbyCreatedAtTimestamp(lobby: LobbyTimestampSource) {
  return parseTimestamp(lobby.createdAt) ?? parseTimestamp(lobby.updatedAt) ?? parseTimestampFromId(lobby.id);
}

export function isLobbyExpired(lobby: LobbyTimestampSource, now = Date.now()) {
  const createdAt = getLobbyCreatedAtTimestamp(lobby);
  if (!createdAt) return false;
  return now - createdAt >= SIX_HOURS_MS;
}

export function filterExpiredLobbies<T extends LobbyTimestampSource>(lobbies: T[], now = Date.now()) {
  return lobbies.filter((lobby) => !isLobbyExpired(lobby, now));
}

export const LOBBY_EXPIRY_MS = SIX_HOURS_MS;

export function sanitizeVoiceLink(value: unknown) {
  return sanitizeWebUrl(value, {
    protocols: ['https:'],
    hostSuffixes: [
      'discord.gg',
      'discord.com',
      'zoom.us',
      'meet.google.com',
      'teams.microsoft.com',
      'guilded.gg'
    ]
  });
}
