export interface ManagedRecord {
  uri: string;
  cid?: string;
  repoDid: string;
  collection: string;
  rkey: string;
  subjectType: 'game_log' | 'review' | 'group' | 'group_message' | 'bluesky_post' | 'user';
  createdByDid: string;
  createdByHandle?: string;
  createdVia: 'skylog';
  recordValue?: Record<string, unknown>;
  moderationState?: 'active' | 'deleted' | 'suppressed';
  deletedAt?: string;
  deletedBy?: string;
  deletionPath?: string;
  deletionError?: string;
  lastModeratedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DelegatedRepoAuthRecord {
  did: string;
  handle: string;
  pds: string;
  session: Record<string, unknown>;
  status: 'active' | 'revoked';
  revokedAt?: string;
  savedAt: string;
  lastValidatedAt?: string;
  lastDeleteAttemptAt?: string;
  lastDeleteSuccessAt?: string;
  lastError?: string;
  updatedAt: string;
}

export interface HiddenSubjectRecord {
  id: string;
  subjectType: 'post' | 'review' | 'game_log' | 'group_message' | 'lobby' | 'lobby_message';
  subjectId: string;
  note?: string;
  hiddenAt: string;
  hiddenBy: string;
}

export interface StoredGroupChatMessage {
  id: string;
  username?: string;
  handle?: string;
  text?: string;
  timestamp?: string;
  createdAt?: string;
  moderation?: {
    action?: string;
    labels?: string[];
    discoverability?: string[];
  };
  [key: string]: unknown;
}

export interface StoredLobby {
  id?: string;
  uri?: string;
  title?: string;
  gameId?: string;
  gameTitle?: string;
  hostName?: string;
  platform?: string;
  lobbyChat?: StoredGroupChatMessage[];
  createdAt?: string;
  updatedAt?: string;
  [key: string]: unknown;
}

export function getLobbyKey(lobby: StoredLobby) {
  return String(lobby.id || lobby.uri || '');
}

export interface ManagedRecordModerationUpdate {
  moderationState: 'active' | 'deleted' | 'suppressed';
  deletedBy?: string;
  deletionPath?: string;
  deletionError?: string;
}
