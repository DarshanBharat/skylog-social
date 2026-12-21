import { listManagedRecords } from '$lib/server/managedRecordStore';
import { getServerPersistence } from '$lib/server/persistence';
import { getLobbyKey, type ManagedRecord, type StoredGroupChatMessage, type StoredLobby } from '$lib/server/persistence/models';
import type { ModerationActionRecord, ModerationAuditEntry, ModerationReport } from '$lib/moderation/types';

type WindowKey = 'last24h' | 'last7d' | 'last30d';
type ActivityKind = 'log' | 'message' | 'lobby' | 'report' | 'moderation_action' | 'audit';

type ActivityEntry = {
  id: string;
  kind: ActivityKind;
  actor?: string;
  actorDid?: string;
  title: string;
  detail?: string;
  subjectId?: string;
  createdAt: string;
  metadata?: Record<string, unknown>;
};

const ACTIVITY_LIMIT = 200;
const MANAGED_RECORD_SCAN_LIMIT = 5000;

function toTime(value: unknown) {
  const time = Date.parse(String(value || ''));
  return Number.isFinite(time) ? time : 0;
}

function toIso(value: unknown) {
  const time = toTime(value);
  return time ? new Date(time).toISOString() : new Date().toISOString();
}

function timeFromMessage(message: StoredGroupChatMessage) {
  const explicitTime = toTime(message.createdAt || message.timestamp);
  if (explicitTime) return explicitTime;

  const idTime = String(message.id || '').match(/(\d{12,})/);
  if (idTime) {
    const parsed = Number(idTime[1]);
    if (Number.isFinite(parsed)) return parsed;
  }

  return Date.now();
}

function within(value: unknown, since: number) {
  const time = toTime(value);
  return time > 0 && time >= since;
}

function actorKey(entry: Pick<ActivityEntry, 'actor' | 'actorDid'>) {
  return String(entry.actorDid || entry.actor || '').trim().toLowerCase();
}

function activityWindows(entries: ActivityEntry[], now = Date.now()) {
  const windows = {
    live: now - 5 * 60 * 1000,
    last24h: now - 24 * 60 * 60 * 1000,
    last7d: now - 7 * 24 * 60 * 60 * 1000,
    last30d: now - 30 * 24 * 60 * 60 * 1000
  };

  const countUsersSince = (since: number) =>
    new Set(
      entries
        .filter((entry) => within(entry.createdAt, since))
        .map(actorKey)
        .filter(Boolean)
    ).size;

  return {
    liveUsers: countUsersSince(windows.live),
    users: {
      last24h: countUsersSince(windows.last24h),
      last7d: countUsersSince(windows.last7d),
      last30d: countUsersSince(windows.last30d)
    }
  };
}

function countByWindow<T>(items: T[], getDate: (item: T) => unknown, now = Date.now()): Record<WindowKey, number> {
  const starts: Record<WindowKey, number> = {
    last24h: now - 24 * 60 * 60 * 1000,
    last7d: now - 7 * 24 * 60 * 60 * 1000,
    last30d: now - 30 * 24 * 60 * 60 * 1000
  };

  return {
    last24h: items.filter((item) => within(getDate(item), starts.last24h)).length,
    last7d: items.filter((item) => within(getDate(item), starts.last7d)).length,
    last30d: items.filter((item) => within(getDate(item), starts.last30d)).length
  };
}

function logActivity(record: ManagedRecord): ActivityEntry {
  const value = record.recordValue || {};
  const gameTitle = String(value.gameTitle || value.title || 'Game log');
  return {
    id: `log:${record.uri}`,
    kind: 'log',
    actor: record.createdByHandle || record.createdByDid,
    actorDid: record.createdByDid,
    title: `Logged ${gameTitle}`,
    detail: String(value.status || record.subjectType),
    subjectId: record.uri,
    createdAt: toIso(record.createdAt),
    metadata: {
      collection: record.collection,
      status: value.status,
      rating: value.rating,
      gameId: value.gameId
    }
  };
}

function messageActivity(gameId: string, message: StoredGroupChatMessage): ActivityEntry {
  const createdAt = new Date(timeFromMessage(message)).toISOString();
  return {
    id: `message:${gameId}:${message.id}`,
    kind: 'message',
    actor: String(message.handle || message.username || 'unknown-user'),
    actorDid: typeof message.did === 'string' ? message.did : undefined,
    title: `Group message in ${gameId}`,
    detail: typeof message.text === 'string' ? message.text : undefined,
    subjectId: String(message.id),
    createdAt,
    metadata: {
      gameId,
      handle: message.handle,
      username: message.username,
      did: message.did,
      moderation: message.moderation
    }
  };
}

function lobbyActivity(lobby: StoredLobby): ActivityEntry {
  const key = getLobbyKey(lobby);
  return {
    id: `lobby:${key}`,
    kind: 'lobby',
    actor: String(lobby.hostName || lobby.repo || 'unknown-host'),
    actorDid: typeof lobby.repo === 'string' && lobby.repo.startsWith('did:') ? lobby.repo : undefined,
    title: `Lobby created for ${lobby.gameTitle || lobby.title || lobby.gameId || 'a game'}`,
    detail: lobby.platform ? `Platform: ${lobby.platform}` : undefined,
    subjectId: key,
    createdAt: toIso(lobby.createdAt || lobby.updatedAt),
    metadata: {
      gameId: lobby.gameId,
      gameTitle: lobby.gameTitle,
      currentPlayers: lobby.currentPlayers,
      maxPlayers: lobby.maxPlayers
    }
  };
}

function reportActivity(report: ModerationReport): ActivityEntry {
  return {
    id: `report:${report.id}`,
    kind: 'report',
    actor: report.reporterDid,
    actorDid: report.reporterDid,
    title: `Report ${report.status}: ${report.subjectType}`,
    detail: report.reason,
    subjectId: report.subjectId,
    createdAt: toIso(report.createdAt),
    metadata: {
      reportedUserDid: report.reportedUserDid,
      description: report.description
    }
  };
}

function actionActivity(action: ModerationActionRecord): ActivityEntry {
  return {
    id: `action:${action.id}`,
    kind: 'moderation_action',
    actor: action.moderatorDid,
    actorDid: action.moderatorDid,
    title: `${action.action}: ${action.subjectType}`,
    detail: action.notes,
    subjectId: action.subjectId,
    createdAt: toIso(action.createdAt),
    metadata: action.metadata
  };
}

function auditActivity(entry: ModerationAuditEntry): ActivityEntry {
  const payload = entry.payload || {};
  return {
    id: `audit:${entry.id}`,
    kind: 'audit',
    actor: typeof payload.actor === 'string' ? payload.actor : undefined,
    title: entry.eventType,
    subjectId: entry.subjectId,
    createdAt: toIso(entry.createdAt),
      metadata: payload
  };
}

export async function loadAdminStats() {
  const persistence = getServerPersistence();
  const [managedRecords, groupChatStore, lobbies, reports, actions, audit] = await Promise.all([
    listManagedRecords(MANAGED_RECORD_SCAN_LIMIT),
    persistence.adminContent.readGroupChatStore(),
    persistence.adminContent.readLobbyStore(),
    persistence.moderation.listReports(1000),
    persistence.moderation.listActions(1000),
    persistence.moderation.listAudit(1000)
  ]);

  const logRecords = managedRecords.filter((record) => record.subjectType === 'game_log');
  const messages = Object.entries(groupChatStore).flatMap(([gameId, list]) =>
    (Array.isArray(list) ? list : []).map((message) => ({ gameId, message }))
  );

  const activity = [
    ...logRecords.map(logActivity),
    ...messages.map(({ gameId, message }) => messageActivity(gameId, message)),
    ...lobbies.map(lobbyActivity),
    ...reports.map(reportActivity),
    ...actions.map(actionActivity),
    ...audit.map(auditActivity)
  ].sort((a, b) => toTime(b.createdAt) - toTime(a.createdAt));

  const uniqueUsers = new Set(activity.map(actorKey).filter(Boolean)).size;
  const windows = activityWindows(activity);

  return {
    generatedAt: new Date().toISOString(),
    users: {
      total: uniqueUsers,
      live: windows.liveUsers,
      ...windows.users
    },
    totals: {
      logs: logRecords.length,
      messages: messages.length,
      lobbies: lobbies.length,
      reports: reports.length,
      moderationActions: actions.length,
      auditEvents: audit.length
    },
    windows: {
      logs: countByWindow(logRecords, (record) => record.createdAt),
    messages: countByWindow(messages, ({ message }) => new Date(timeFromMessage(message)).toISOString()),
      lobbies: countByWindow(lobbies, (lobby) => lobby.createdAt || lobby.updatedAt),
      activity: countByWindow(activity, (entry) => entry.createdAt)
    },
    activity: activity.slice(0, ACTIVITY_LIMIT)
  };
}
