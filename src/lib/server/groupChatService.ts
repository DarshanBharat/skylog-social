import { appendModerationDecision } from '$lib/moderation/store';
import { randomUUID } from 'node:crypto';
import { moderateContent } from '$lib/moderation/pipeline';
import { listGroupChatMessages, upsertGroupChatMessage } from '$lib/server/adminContentStore';
import type { StoredGroupChatMessage } from '$lib/server/persistence/models';
import { HttpError } from './http';
import type { ValidatedGroupChatMessage } from './validation';

const MAX_MESSAGES_PER_GAME = 200;

export async function listMessagesForGame(gameId: string, input: { limit?: number; cursor?: string | null } = {}) {
  const limit = Math.min(Math.max(input.limit ?? 50, 1), 100);
  const cursorTime = input.cursor ? Date.parse(input.cursor) : NaN;
  const messages = (await listGroupChatMessages(gameId))
    .slice()
    .sort((a: any, b: any) => new Date(b.createdAt || b.id || 0).getTime() - new Date(a.createdAt || a.id || 0).getTime())
    .filter((message: any) => {
      if (!Number.isFinite(cursorTime)) return true;
      return new Date(message.createdAt || message.id || 0).getTime() < cursorTime;
    })
    .slice(0, limit);

  return {
    messages: messages.slice().reverse(),
    nextCursor: messages.length === limit ? String((messages[messages.length - 1] as any)?.createdAt || '') || null : null
  };
}

export async function storeModeratedGroupMessage(
  gameId: string,
  message: ValidatedGroupChatMessage
) {
  if (!gameId) {
    throw new HttpError(400, 'Invalid message');
  }
  // Message identifiers are server-owned: client-selected IDs can overwrite another sender.
  message.id = randomUUID();

  const moderationInput = {
    subjectType: 'group_message' as const,
    subjectId: message.id,
    authorDid: message.did,
    text: message.text,
    links: message.links,
    metadata: {
      gameId,
      username: message.username
    }
  };
  const decision = moderateContent(moderationInput);
  try {
    await appendModerationDecision(moderationInput, decision);
  } catch (err) {
    console.error('[group-chat] Failed to persist moderation decision', {
      gameId,
      messageId: message.id,
      error: err instanceof Error ? err.message : String(err)
    });
  }

  if (decision.action === 'reject' || decision.action === 'escalate') {
    throw new HttpError(403, 'Message blocked by moderation policy', { decision });
  }

  const moderatedMessage: StoredGroupChatMessage = {
    ...message.raw,
    id: message.id,
    text: message.text,
    did: message.did,
    createdAt: new Date().toISOString(),
    moderation: {
      action: decision.action,
      labels: decision.labels.map((label) => label.key),
      discoverability: decision.discoverability
    }
  };
  await upsertGroupChatMessage(gameId, moderatedMessage, MAX_MESSAGES_PER_GAME);

  return { message: moderatedMessage, decision };
}
