import { getServerPersistence } from '$lib/server/persistence';
import {
  getLobbyKey,
  type StoredGroupChatMessage,
  type StoredLobby
} from '$lib/server/persistence/models';

export type {
  StoredGroupChatMessage,
  StoredLobby
} from '$lib/server/persistence/models';
export { getLobbyKey } from '$lib/server/persistence/models';

export async function readGroupChatStore() {
  return getServerPersistence().adminContent.readGroupChatStore();
}

export async function writeGroupChatStore(store: Record<string, StoredGroupChatMessage[]>) {
  return getServerPersistence().adminContent.writeGroupChatStore(store);
}

export async function listGroupChatMessages(gameId: string) {
  return getServerPersistence().adminContent.listGroupChatMessages(gameId);
}

export async function upsertGroupChatMessage(
  gameId: string,
  message: StoredGroupChatMessage,
  maxMessages: number
) {
  return getServerPersistence().adminContent.upsertGroupChatMessage(gameId, message, maxMessages);
}

export async function deleteGroupChatMessage(gameId: string, messageId: string) {
  return getServerPersistence().adminContent.deleteGroupChatMessage(gameId, messageId);
}

export async function readLobbyStore() {
  return getServerPersistence().adminContent.readLobbyStore();
}

export async function writeLobbyStore(lobbies: StoredLobby[]) {
  return getServerPersistence().adminContent.writeLobbyStore(lobbies);
}

export async function upsertLobby(lobby: StoredLobby, maxLobbies: number) {
  return getServerPersistence().adminContent.upsertLobby(lobby, maxLobbies);
}

export async function deleteLobby(lobbyKey: string) {
  return getServerPersistence().adminContent.deleteLobby(lobbyKey);
}

export async function deleteLobbyMessage(lobbyKey: string, messageId: string) {
  return getServerPersistence().adminContent.deleteLobbyMessage(lobbyKey, messageId);
}

export async function removeLobbyByUri(uri: string) {
  return getServerPersistence().adminContent.removeLobbyByUri(uri);
}
