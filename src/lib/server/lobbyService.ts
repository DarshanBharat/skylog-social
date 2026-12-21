import { filterExpiredLobbies } from '$lib/lobbies';
import {
  deleteLobby,
  getLobbyKey,
  readLobbyStore,
  upsertLobby,
  writeLobbyStore
} from '$lib/server/adminContentStore';
import { HttpError } from './http';
import type { ValidatedLobbyPayload } from './validation';

const MAX_LOBBIES = 100;

export async function listActiveLobbies() {
  const lobbies = await readLobbyStore();
  const activeLobbies = filterExpiredLobbies(lobbies);
  // A read must not replace the entire store: that can erase a concurrently created lobby.
  return activeLobbies;
}

export async function saveLobby(lobby: ValidatedLobbyPayload) {
  const key = getLobbyKey(lobby);
  if (!key) {
    throw new HttpError(400, 'Missing lobby id');
  }

  const activeLobby = filterExpiredLobbies([lobby])[0];
  if (!activeLobby) {
    throw new HttpError(400, 'Lobby is already expired');
  }

  return upsertLobby(activeLobby, MAX_LOBBIES);
}

export async function removeLobby(lobbyKey: string) {
  if (!lobbyKey) {
    throw new HttpError(400, 'Missing lobby id');
  }

  await deleteLobby(lobbyKey);
}
