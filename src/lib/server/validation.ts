import type { ModerationInput, ModerationReport, ModerationSubjectType } from '$lib/moderation/types';
import { sanitizeVoiceLink } from '$lib/lobbies';
import { HttpError } from './http';
import { isAtprotoRecordOwner } from './ownership';

type UnknownRecord = Record<string, unknown>;

const MAX_SHORT_TEXT_LENGTH = 256;
const MAX_MESSAGE_TEXT_LENGTH = 2000;
const MAX_REPORT_DESCRIPTION_LENGTH = 4000;
const MAX_LINKS = 10;
const MAX_EVIDENCE_KEYS = 30;
const MANAGED_RECORD_SUBJECT_TYPES = new Set([
  'game_log',
  'review',
  'group',
  'group_message',
  'bluesky_post',
  'user'
]);
const REPORT_REASONS = new Set([
  'spam',
  'harassment',
  'hate_speech',
  'threat',
  'piracy',
  'cheating_marketplace',
  'malware',
  'self_harm',
  'sexual_content',
  'child_safety',
  'doxxing',
  'misinformation',
  'extremist_content',
  'other'
]);
const MODERATION_SUBJECT_TYPES = new Set([
  'game_log',
  'review',
  'profile',
  'group',
  'group_message',
  'bluesky_post',
  'user'
]);
const ADMIN_HIDE_SUBJECT_TYPES = new Set(['post', 'review', 'game_log', 'group_message', 'lobby', 'lobby_message']);

export interface ValidatedGroupChatMessage {
  id: string;
  text: string;
  username?: string;
  did?: string;
  links: string[];
  raw: UnknownRecord;
}

export interface ValidatedLobbyPayload extends UnknownRecord {
  id?: string;
  uri?: string;
  voiceLink?: string;
}

export interface ValidatedDelegatedSessionInput {
  did: string;
  handle: string;
  accessJwt: string;
  raw: UnknownRecord;
}

export interface ValidatedManagedRecordInput {
  uri: string;
  repoDid: string;
  collection: string;
  rkey: string;
  subjectType: 'game_log' | 'review' | 'group' | 'group_message' | 'bluesky_post' | 'user';
  createdByDid: string;
  createdByHandle?: string;
  cid?: string;
  recordValue?: Record<string, unknown>;
  createdAt?: string;
}

export interface ValidatedReportInput {
  subjectType: ModerationSubjectType;
  subjectId: string;
  reason: ModerationReport['reason'];
  reportedUserDid?: string;
  description?: string;
  evidence?: Record<string, unknown>;
}

export interface ValidatedAdminDeleteInput {
  action: 'delete';
  targetType: 'group_message' | 'lobby' | 'lobby_message';
  gameId?: string;
  messageId?: string;
  lobbyKey?: string;
  note: string;
}

export interface ValidatedSessionCookiePayload {
  session: UnknownRecord;
}

export interface ValidatedAdminHidePayload {
  action: 'hide';
  subjectType: 'post' | 'review' | 'game_log' | 'group_message' | 'lobby' | 'lobby_message';
  subjectId: string;
  note: string;
}

export interface ValidatedAdminRecordPayload {
  uri: string;
  note: string;
}

function expectRecord(value: unknown, message: string): UnknownRecord {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new HttpError(400, message);
  }

  return value as UnknownRecord;
}

function expectNonEmptyString(value: unknown, message: string) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new HttpError(400, message);
  }

  return value.trim();
}

function limitString(value: string, maxLength: number, message: string) {
  if (value.length > maxLength) {
    throw new HttpError(400, message);
  }

  return value;
}

function expectLimitedString(value: unknown, message: string, maxLength = MAX_SHORT_TEXT_LENGTH) {
  return limitString(expectNonEmptyString(value, message), maxLength, message);
}

function optionalTrimmedString(value: unknown, maxLength = MAX_SHORT_TEXT_LENGTH) {
  if (typeof value !== 'string' || !value.trim()) return undefined;
  return limitString(value.trim(), maxLength, 'Field is too long');
}

function optionalRecord(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return undefined;
  }

  if (Object.keys(value).length > MAX_EVIDENCE_KEYS) {
    throw new HttpError(400, 'Object contains too many fields');
  }

  return value as Record<string, unknown>;
}

function stringArray(value: unknown, maxItems = MAX_LINKS) {
  if (!Array.isArray(value)) return [];

  return value
    .filter((entry): entry is string => typeof entry === 'string' && entry.trim().length > 0)
    .slice(0, maxItems)
    .map((entry) => limitString(entry.trim(), 2048, 'Link is too long'));
}

function expectEnum(value: unknown, allowed: Set<string>, message: string) {
  const parsed = expectLimitedString(value, message);
  if (!allowed.has(parsed)) {
    throw new HttpError(400, message);
  }
  return parsed;
}

export function parseLobbyPayload(input: unknown): ValidatedLobbyPayload {
  const lobby = expectRecord(input, 'Invalid lobby payload');

  if (!optionalTrimmedString(lobby.id) && !optionalTrimmedString(lobby.uri)) {
    throw new HttpError(400, 'Missing lobby id');
  }
  if (!Array.isArray(lobby.members) || lobby.members.length < 1 || lobby.members.length > 100 ||
      lobby.members.some(member => !member || typeof member !== 'object' || Array.isArray(member) || typeof member.did !== 'string') ||
      lobby.members.filter(member => member.isHost === true).length !== 1) {
    throw new HttpError(400, 'Lobby must contain members and exactly one host with a DID');
  }
  if (!Number.isInteger(lobby.maxPlayers) || Number(lobby.maxPlayers) < lobby.members.length || Number(lobby.maxPlayers) > 100) {
    throw new HttpError(400, 'Invalid lobby capacity');
  }
  if (lobby.lobbyChat !== undefined && (!Array.isArray(lobby.lobbyChat) || lobby.lobbyChat.length > 200)) {
    throw new HttpError(400, 'Lobby chat is too large');
  }

  return {
    ...lobby,
    id: optionalTrimmedString(lobby.id),
    uri: optionalTrimmedString(lobby.uri, 512),
    voiceLink: sanitizeVoiceLink(lobby.voiceLink)
  };
}

export function parseGroupChatMessagePayload(input: unknown): ValidatedGroupChatMessage {
  const message = expectRecord(input, 'Invalid message');
  const id = expectLimitedString(message.id, 'Invalid message');
  const text = expectLimitedString(message.text, 'Invalid message', MAX_MESSAGE_TEXT_LENGTH);
  const links = stringArray(message.links);

  return {
    id,
    text,
    username: optionalTrimmedString(message.username),
    did: optionalTrimmedString(message.did, 512),
    links,
    raw: message
  };
}

export function parseDelegatedSessionPayload(input: unknown): ValidatedDelegatedSessionInput {
  const body = expectRecord(input, 'Invalid delegated session payload');
  const session = expectRecord(
    body.session,
    'session.did, session.handle, and session.accessJwt are required'
  );

  return {
    did: expectLimitedString(
      session.did,
      'session.did, session.handle, and session.accessJwt are required',
      512
    ),
    handle: expectLimitedString(
      session.handle,
      'session.did, session.handle, and session.accessJwt are required'
    ),
    accessJwt: expectLimitedString(
      session.accessJwt,
      'session.did, session.handle, and session.accessJwt are required',
      8192
    ),
    raw: session
  };
}

export function parseDelegatedSessionDeletePayload(input: unknown) {
  const body = expectRecord(input, 'Invalid delegated session payload');
  return expectLimitedString(body.did, 'did is required', 512);
}

export function parseManagedRecordPayload(input: unknown): ValidatedManagedRecordInput {
  const body = expectRecord(
    input,
    'uri, repoDid, collection, rkey, subjectType, and createdByDid are required'
  );
  if (typeof body.uri !== 'string' || typeof body.repoDid !== 'string' ||
      body.uri !== `at://${body.repoDid}/${body.collection}/${body.rkey}` ||
      body.createdByDid !== body.repoDid || !isAtprotoRecordOwner(body.repoDid, body.uri)) {
    throw new HttpError(400, 'Record URI does not match its owner, collection and key');
  }
  if (body.createdAt !== undefined && (typeof body.createdAt !== 'string' || !Number.isFinite(Date.parse(body.createdAt)))) {
    throw new HttpError(400, 'Invalid record timestamp');
  }

  return {
    uri: expectLimitedString(
      body.uri,
      'uri, repoDid, collection, rkey, subjectType, and createdByDid are required',
      1024
    ),
    repoDid: expectLimitedString(
      body.repoDid,
      'uri, repoDid, collection, rkey, subjectType, and createdByDid are required',
      512
    ),
    collection: expectLimitedString(
      body.collection,
      'uri, repoDid, collection, rkey, subjectType, and createdByDid are required'
    ),
    rkey: expectLimitedString(
      body.rkey,
      'uri, repoDid, collection, rkey, subjectType, and createdByDid are required'
    ),
    subjectType: expectEnum(
      body.subjectType,
      MANAGED_RECORD_SUBJECT_TYPES,
      'uri, repoDid, collection, rkey, subjectType, and createdByDid are required'
    ) as ValidatedManagedRecordInput['subjectType'],
    createdByDid: expectLimitedString(
      body.createdByDid,
      'uri, repoDid, collection, rkey, subjectType, and createdByDid are required',
      512
    ),
    createdByHandle: optionalTrimmedString(body.createdByHandle),
    cid: optionalTrimmedString(body.cid),
    recordValue: optionalRecord(body.recordValue),
    createdAt: optionalTrimmedString(body.createdAt)
  };
}

export function parseManagedRecordDeleteUri(uri: string | null) {
  return expectLimitedString(uri, 'uri is required', 1024);
}

export function parseReportPayload(input: unknown): ValidatedReportInput {
  const body = expectRecord(input, 'subjectType, subjectId, and reason are required');

  return {
    subjectType: expectEnum(
      body.subjectType,
      MODERATION_SUBJECT_TYPES,
      'subjectType, subjectId, and reason are required'
    ) as ModerationSubjectType,
    subjectId: expectLimitedString(
      body.subjectId,
      'subjectType, subjectId, and reason are required',
      1024
    ),
    reason: expectEnum(
      body.reason,
      REPORT_REASONS,
      'subjectType, subjectId, and reason are required'
    ) as ModerationReport['reason'],
    reportedUserDid: optionalTrimmedString(body.reportedUserDid, 512),
    description: optionalTrimmedString(body.description, MAX_REPORT_DESCRIPTION_LENGTH),
    evidence: optionalRecord(body.evidence)
  };
}

export function parseAdminDeletePayload(input: unknown): ValidatedAdminDeleteInput {
  const body = expectRecord(input, 'Unsupported action');
  const action = expectLimitedString(body.action, 'Unsupported action');
  if (action !== 'delete') {
    throw new HttpError(400, 'Unsupported action');
  }

  const note = expectLimitedString(body.note, 'moderation note is required', MAX_SHORT_TEXT_LENGTH);
  const targetType = expectLimitedString(body.targetType, 'Unsupported targetType');
  if (targetType === 'group_message') {
    return {
      action,
      targetType,
      gameId: expectLimitedString(body.gameId, 'gameId and messageId are required'),
      messageId: expectLimitedString(body.messageId, 'gameId and messageId are required'),
      note
    };
  }

  if (targetType === 'lobby') {
    return {
      action,
      targetType,
      lobbyKey: expectLimitedString(body.lobbyKey, 'lobbyKey is required', 1024),
      note
    };
  }

  if (targetType === 'lobby_message') {
    return {
      action,
      targetType,
      lobbyKey: expectLimitedString(body.lobbyKey, 'lobbyKey and messageId are required', 1024),
      messageId: expectLimitedString(body.messageId, 'lobbyKey and messageId are required'),
      note
    };
  }

  throw new HttpError(400, 'Unsupported targetType');
}

export function parseSessionCookiePayload(input: unknown): ValidatedSessionCookiePayload {
  const body = expectRecord(input, 'Session data is required');
  const session = expectRecord(body.session, 'Session data is required');
  return { session };
}

export function parseModerationInputPayload(input: unknown): ModerationInput {
  const body = expectRecord(input, 'subjectType and subjectId are required');
  return {
    subjectType: expectEnum(body.subjectType, MODERATION_SUBJECT_TYPES, 'subjectType and subjectId are required') as ModerationSubjectType,
    subjectId: expectLimitedString(body.subjectId, 'subjectType and subjectId are required', 1024),
    authorDid: optionalTrimmedString(body.authorDid, 512),
    uri: optionalTrimmedString(body.uri, 1024),
    text: optionalTrimmedString(body.text, MAX_REPORT_DESCRIPTION_LENGTH),
    links: stringArray(body.links),
    imageUrls: stringArray(body.imageUrls),
    metadata: optionalRecord(body.metadata)
  };
}

export function parseAdminHidePayload(input: unknown): ValidatedAdminHidePayload {
  const body = expectRecord(input, 'action=hide, subjectType, and subjectId are required');
  const action = expectLimitedString(body.action, 'action=hide, subjectType, and subjectId are required');
  if (action !== 'hide') {
    throw new HttpError(400, 'action=hide, subjectType, and subjectId are required');
  }

  return {
    action,
    subjectType: expectEnum(body.subjectType, ADMIN_HIDE_SUBJECT_TYPES, 'action=hide, subjectType, and subjectId are required') as ValidatedAdminHidePayload['subjectType'],
    subjectId: expectLimitedString(body.subjectId, 'action=hide, subjectType, and subjectId are required', 1024),
    note: expectLimitedString(body.note, 'moderation note is required', MAX_SHORT_TEXT_LENGTH)
  };
}

export function parseAdminRecordPayload(input: unknown): ValidatedAdminRecordPayload {
  const body = expectRecord(input, 'uri is required');
  return {
    uri: expectLimitedString(body.uri, 'uri is required', 1024),
    note: expectLimitedString(body.note, 'moderation note is required', MAX_SHORT_TEXT_LENGTH)
  };
}
