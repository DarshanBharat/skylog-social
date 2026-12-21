export interface ChatMessage {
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

export type ReplyTarget = NonNullable<ChatMessage['replyTo']>;

export interface Lobby {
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
    did?: string;
  }[];
  lobbyChat: ChatMessage[];
}
