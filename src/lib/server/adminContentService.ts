import {
  deleteGroupChatMessage,
  deleteLobby,
  deleteLobbyMessage,
  getLobbyKey,
  readGroupChatStore,
  readLobbyStore
} from '$lib/server/adminContentStore';
import type { ValidatedAdminDeleteInput } from './validation';

export function summarizeGroupChats(store: Record<string, any[]>) {
  return Object.entries(store)
    .map(([gameId, messages]) => ({
      gameId,
      messageCount: messages.length,
      messages: messages
        .slice()
        .sort((a, b) => String(b.timestamp || '').localeCompare(String(a.timestamp || '')))
        .slice(0, 50)
    }))
    .sort((a, b) => b.messageCount - a.messageCount);
}

export function summarizeLobbies(lobbies: any[]) {
  return lobbies.map((lobby) => ({
    ...lobby,
    lobbyKey: getLobbyKey(lobby),
    lobbyChatCount: Array.isArray(lobby.lobbyChat) ? lobby.lobbyChat.length : 0
  }));
}

export async function loadAdminContentSummary() {
  const [groupChatStore, lobbies] = await Promise.all([readGroupChatStore(), readLobbyStore()]);

  return {
    groupChats: summarizeGroupChats(groupChatStore),
    lobbies: summarizeLobbies(lobbies)
  };
}

export async function applyAdminContentDelete(input: ValidatedAdminDeleteInput) {
  if (input.targetType === 'group_message' && input.gameId && input.messageId) {
    await deleteGroupChatMessage(input.gameId, input.messageId);
    return;
  }

  if (input.targetType === 'lobby' && input.lobbyKey) {
    await deleteLobby(input.lobbyKey);
    return;
  }

  if (input.targetType === 'lobby_message' && input.lobbyKey && input.messageId) {
    await deleteLobbyMessage(input.lobbyKey, input.messageId);
  }
}
