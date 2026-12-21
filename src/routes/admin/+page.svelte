<script lang="ts">
  import { onMount } from 'svelte';
  import { auth } from '$lib/atproto/auth.svelte';
  import { toast } from '$lib/toast.svelte';

  type ModerationReport = {
    id: string;
    subjectType: string;
    subjectId: string;
    reportedUserDid?: string;
    reporterDid?: string;
    reason: string;
    description?: string;
    status: 'open' | 'triaged' | 'actioned' | 'dismissed';
    createdAt: string;
  };

  type AdminGroupChat = {
    gameId: string;
    messageCount: number;
    messages: unknown[];
  };

  type AdminLobby = {
    lobbyKey: string;
    title?: string;
    gameTitle?: string;
    lobbyChatCount: number;
  };

  type ManagedRecordSummary = {
    uri: string;
    collection: string;
    repoDid: string;
    subjectType: string;
    moderationState?: 'active' | 'deleted' | 'suppressed';
    deletionPath?: string;
  };

  type ModerationActionSummary = {
    id: string;
    subjectType: string;
    subjectId: string;
    action: string;
    moderatorDid?: string;
    notes?: string;
    metadata?: {
      deletionPath?: string;
      collection?: string;
    };
    createdAt: string;
  };

  type ModerationAuditEntry = {
    id: string;
    eventType: string;
    subjectType?: string;
    subjectId?: string;
    payload?: Record<string, unknown>;
    createdAt: string;
  };

  type AdminActivityEntry = {
    id: string;
    kind: 'log' | 'message' | 'lobby' | 'report' | 'moderation_action' | 'audit';
    actor?: string;
    actorDid?: string;
    title: string;
    detail?: string;
    subjectId?: string;
    createdAt: string;
    metadata?: Record<string, unknown>;
  };

  type AdminStats = {
    generatedAt: string;
    users: {
      total: number;
      live: number;
      last24h: number;
      last7d: number;
      last30d: number;
    };
    totals: {
      logs: number;
      messages: number;
      lobbies: number;
      reports: number;
      moderationActions: number;
      auditEvents: number;
    };
    windows: {
      logs: Record<'last24h' | 'last7d' | 'last30d', number>;
      messages: Record<'last24h' | 'last7d' | 'last30d', number>;
      lobbies: Record<'last24h' | 'last7d' | 'last30d', number>;
      activity: Record<'last24h' | 'last7d' | 'last30d', number>;
    };
    activity: AdminActivityEntry[];
  };

  let reports = $state<ModerationReport[]>([]);
  let groupChats = $state<AdminGroupChat[]>([]);
  let lobbies = $state<AdminLobby[]>([]);
  let managedRecords = $state<ManagedRecordSummary[]>([]);
  let moderationActions = $state<ModerationActionSummary[]>([]);
  let auditEntries = $state<ModerationAuditEntry[]>([]);
  let reportPreviews = $state<Record<string, { value?: any; cid?: string; error?: string }>>({});
  let adminStats = $state<AdminStats | null>(null);

  let isLoading = $state(true);
  let errorMessage = $state('');
  let pendingReportId = $state('');

  const postReports = $derived(
    reports.filter((report) =>
      ['bluesky_post', 'review', 'game_log', 'group_message'].includes(report.subjectType)
    )
  );

  const openPostReports = $derived(
    postReports.filter((report) => report.status === 'open')
  );

  const archivedPostReports = $derived(
    postReports.filter((report) => report.status !== 'open')
  );

  const reportStats = $derived([
    {
      label: 'Content Reports',
      value: postReports.length,
      detail: `${openPostReports.length} open · ${archivedPostReports.length} archived`
    },
    {
      label: 'All Reports',
      value: reports.length,
      detail: `${reports.filter((report) => report.status === 'open').length} open`
    },
    {
      label: 'Managed Records',
      value: managedRecords.length,
      detail: `${managedRecords.filter((record) => record.moderationState === 'deleted' || record.moderationState === 'suppressed').length} moderated`
    },
    {
      label: 'Community Content',
      value: groupChats.reduce((sum, chat) => sum + chat.messageCount, 0),
      detail: `${lobbies.length} lobbies`
    }
  ]);

  const activityKindLabels: Record<AdminActivityEntry['kind'], string> = {
    log: 'Log',
    message: 'Message',
    lobby: 'Lobby',
    report: 'Report',
    moderation_action: 'Mod action',
    audit: 'Audit'
  };

  function parseAtUri(uri: string) {
    if (!uri.startsWith('at://')) return null;
    const [repo, collection, rkey] = uri.replace('at://', '').split('/');
    if (!repo || !collection || !rkey) return null;
    return { repo, collection, rkey };
  }

  function formatDate(value: string | undefined) {
    if (!value) return 'Unknown date';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    return date.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit'
    });
  }

  function subjectShortId(subjectId: string) {
    if (!subjectId) return 'Unknown subject';
    if (subjectId.length <= 72) return subjectId;
    return `${subjectId.slice(0, 38)}...${subjectId.slice(-24)}`;
  }

  function formatNumber(value: number | undefined) {
    return (value ?? 0).toLocaleString();
  }

  function getSkylogRecordHref(report: ModerationReport) {
    const groupMessage = findReportedGroupMessage(report);
    if (groupMessage) return `/groups?game=${encodeURIComponent(groupMessage.gameId)}`;
    const parsed = parseAtUri(report.subjectId);
    if (!parsed) return '';
    return `/profile/${encodeURIComponent(parsed.repo)}/entry/${encodeURIComponent(report.subjectId)}`;
  }

  function getReportPreview(report: ModerationReport) {
    return reportPreviews[report.id] || {};
  }

  function findReportedGroupMessage(report: ModerationReport) {
    if (report.subjectType !== 'group_message') return null;
    for (const chat of groupChats) {
      const message = chat.messages.find((item: any) => String(item?.id || '') === report.subjectId);
      if (message) return { gameId: chat.gameId, message: message as any };
    }
    return null;
  }

  function getPreviewTitle(report: ModerationReport) {
    const groupMessage = findReportedGroupMessage(report);
    if (groupMessage) return `Group message in game ${groupMessage.gameId}`;
    const value = getReportPreview(report).value || {};
    return value.gameTitle || value.title || value.name || 'Reported skylog record';
  }

  function getPreviewBody(report: ModerationReport) {
    const groupMessage = findReportedGroupMessage(report);
    if (groupMessage) return String(groupMessage.message?.text || '');
    const value = getReportPreview(report).value || {};
    return value.review || value.text || value.description || '';
  }

  function getSubjectLabel(report: ModerationReport) {
    const labels: Record<string, string> = {
      group_message: 'Group message',
      game_log: 'Game log',
      review: 'Review',
      bluesky_post: 'Bluesky post'
    };
    return labels[report.subjectType] || report.subjectType.replace('_', ' ');
  }

  function getReportContext(report: ModerationReport) {
    const groupMessage = findReportedGroupMessage(report);
    if (groupMessage) return `Game room ${groupMessage.gameId}`;
    const parsed = parseAtUri(report.subjectId);
    if (parsed) return parsed.collection;
    return 'Local Skylog content';
  }

  function getReportedAuthor(report: ModerationReport) {
    const groupMessage = findReportedGroupMessage(report);
    return groupMessage?.message?.handle || groupMessage?.message?.username || report.reportedUserDid || 'Unknown author';
  }

  function getReportContentStatus(report: ModerationReport) {
    if (findReportedGroupMessage(report)) return '';
    if (getReportPreview(report).error) return getReportPreview(report).error;
    if (parseAtUri(report.subjectId)) return 'Loading full record...';
    return 'This local content is no longer available in storage.';
  }

  async function loadReportPreviews(nextReports: ModerationReport[]) {
    const atUriReports = nextReports.filter((report) => parseAtUri(report.subjectId));
    const entries = await Promise.all(
      atUriReports.map(async (report) => {
        const parsed = parseAtUri(report.subjectId);
        if (!parsed) return [report.id, { error: 'Invalid AT URI' }] as const;

        try {
          const headers: Record<string, string> = {};
          if (auth.accessToken) headers.Authorization = `Bearer ${auth.accessToken}`;
          const res = await fetch(
            `/api/bsky/record?repo=${encodeURIComponent(parsed.repo)}&collection=${encodeURIComponent(parsed.collection)}&rkey=${encodeURIComponent(parsed.rkey)}`,
            { headers }
          );
          const data = await res.json().catch(() => ({}));
          if (!res.ok) {
            throw new Error(data.error || 'Record preview unavailable');
          }
          return [report.id, { value: data.value ?? data.record?.value ?? data, cid: data.cid }] as const;
        } catch (err) {
          return [
            report.id,
            { error: err instanceof Error ? err.message : 'Record preview unavailable' }
          ] as const;
        }
      })
    );

    reportPreviews = Object.fromEntries(entries);
  }

  async function loadDashboard() {
    isLoading = true;
    errorMessage = '';

    try {
      const [reportsRes, contentRes, recordsRes, auditRes, statsRes] = await Promise.all([
        fetch('/api/reports'),
        fetch('/api/admin/content'),
        fetch('/api/admin/records'),
        fetch('/api/admin/audit?limit=12'),
        fetch('/api/admin/stats')
      ]);

      const [reportsData, contentData, recordsData, auditData, statsData] = await Promise.all([
        reportsRes.json().catch(() => ({})),
        contentRes.json().catch(() => ({})),
        recordsRes.json().catch(() => ({})),
        auditRes.json().catch(() => ({})),
        statsRes.json().catch(() => ({}))
      ]);

      if (!reportsRes.ok) throw new Error(reportsData.error || 'Failed to load reports');
      if (!contentRes.ok) throw new Error(contentData.error || 'Failed to load content stats');
      if (!recordsRes.ok) throw new Error(recordsData.error || 'Failed to load moderation records');
      if (!auditRes.ok) throw new Error(auditData.error || 'Failed to load audit events');
      if (!statsRes.ok) throw new Error(statsData.error || 'Failed to load admin stats');

      reports = Array.isArray(reportsData.reports) ? reportsData.reports : [];
      groupChats = Array.isArray(contentData.groupChats) ? contentData.groupChats : [];
      lobbies = Array.isArray(contentData.lobbies) ? contentData.lobbies : [];
      managedRecords = Array.isArray(recordsData.managedRecords) ? recordsData.managedRecords : [];
      moderationActions = Array.isArray(recordsData.moderationActions) ? recordsData.moderationActions : [];
      auditEntries = Array.isArray(auditData.audit) ? auditData.audit : [];
      adminStats = statsData as AdminStats;
      await loadReportPreviews(reports);
    } catch (err) {
      errorMessage = err instanceof Error ? err.message : 'Failed to load admin dashboard';
    } finally {
      isLoading = false;
    }
  }

  async function updateReportArchiveStatus(report: ModerationReport, status: ModerationReport['status']) {
    pendingReportId = report.id;

    try {
      const res = await fetch('/api/reports', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: report.id, status })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Failed to update report');
      }
      reports = reports.map((item) => (item.id === report.id ? data.report : item));
      toast.show(status === 'open' ? 'Report restored.' : 'Report archived.', 'success');
    } catch (err: any) {
      toast.show(err?.message || 'Failed to update report', 'error');
    } finally {
      pendingReportId = '';
    }
  }

  async function moderatePostReport(report: ModerationReport) {
    const reportedGroupMessage = findReportedGroupMessage(report);
    if (reportedGroupMessage) {
      pendingReportId = report.id;

      try {
        const res = await fetch('/api/admin/content', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'delete',
            targetType: 'group_message',
            gameId: reportedGroupMessage.gameId,
            messageId: report.subjectId,
            note: `Deleted from report ${report.id}`
          })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || 'Failed to delete reported group message');
        }

        toast.show('Reported group message deleted.', 'success');
        await updateReportArchiveStatus(report, 'actioned');
        await loadDashboard();
      } catch (err: any) {
        toast.show(err?.message || 'Failed to delete reported group message', 'error');
      } finally {
        pendingReportId = '';
      }
      return;
    }

    if (!parseAtUri(report.subjectId)) {
      toast.show('This report does not point to an ATProto record URI.', 'error');
      return;
    }

    if (!auth.user?.authenticated) {
      toast.show('Sign in first to moderate a reported post.', 'info');
      return;
    }

    pendingReportId = report.id;

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json'
      };
      if (auth.accessToken) headers.Authorization = `Bearer ${auth.accessToken}`;

      const res = await fetch('/api/admin/records', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          uri: report.subjectId,
          note: `Moderated from report ${report.id}`
        })
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Failed to moderate reported post');
      }

      toast.show(
        data.deletionPath === 'REMOTE_RECORD_DELETION'
          ? 'Reported post deleted from ATProto.'
          : 'Reported post suppressed locally.',
        'success'
      );
      await updateReportArchiveStatus(report, 'actioned');
      await loadDashboard();
    } catch (err: any) {
      toast.show(err?.message || 'Failed to moderate reported post', 'error');
    } finally {
      pendingReportId = '';
    }
  }

  onMount(() => {
    void (async () => {
      await auth.restorePromise;
      const hasSession = await auth.ensureServerSession();
      if (!hasSession) {
        errorMessage = 'Authentication required';
        isLoading = false;
        return;
      }

      await loadDashboard();
    })();
  });
</script>

<div class="space-y-7">
  <section class="surface-card relative overflow-hidden rounded-[1.6rem] px-5 pb-5 pt-4 md:px-6">
    <div class="pointer-events-none absolute inset-0 bg-gradient-to-br from-[#28443a]/50 via-transparent to-[#30261a]/45"></div>
    <div class="pointer-events-none absolute -right-16 top-[-3rem] h-48 w-48 rounded-full bg-[#f38020]/12 blur-3xl"></div>
    <div class="relative z-10 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
      <div class="space-y-2">
        <span class="font-mono text-[9px] uppercase tracking-[0.18em] text-[#f38020]">Admin</span>
        <h1 class="font-sans text-[1.8rem] font-bold uppercase leading-none tracking-[-0.075em] text-white md:text-[2.4rem]">
          Moderation dashboard
        </h1>
        <p class="max-w-2xl text-[13px] leading-relaxed text-[#bfc9c4]">
          Review reported content, inspect the full text, then delete, ignore, or restore reports.
        </p>
      </div>

      <button
        type="button"
        onclick={loadDashboard}
        disabled={isLoading}
        class="w-full rounded-full border border-white/10 bg-white/5 px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[#bfc9c4] transition-colors hover:border-white/20 hover:text-white disabled:opacity-50 sm:w-auto"
      >
        {isLoading ? 'Refreshing' : 'Refresh'}
      </button>
    </div>
  </section>

  {#if errorMessage}
    <section class="rounded-[1rem] border border-rose-500/25 bg-rose-500/10 p-4 text-[13px] text-rose-200">
      <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div class="font-mono text-[9px] uppercase tracking-[0.18em] text-rose-200">Admin access</div>
          <p class="mt-1">{errorMessage}</p>
        </div>
        {#if errorMessage.toLowerCase().includes('authentication')}
          <a
            href="/login"
            class="inline-flex items-center justify-center rounded-full border border-rose-200/25 bg-rose-200/10 px-4 py-2 font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-rose-50 hover:bg-rose-200/20"
          >
            Sign in again
          </a>
        {/if}
      </div>
    </section>
  {/if}

  <section class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
    {#each reportStats as stat}
      <article class="surface-card-soft rounded-[1rem] p-4 text-center">
        <div class="font-mono text-[8.5px] uppercase tracking-[0.18em] text-[#b7becf]">{stat.label}</div>
        <div class="mt-2 font-sans text-[1.7rem] font-bold leading-none tracking-[-0.06em] text-white">{stat.value}</div>
        <div class="mt-1 text-[11px] text-[#f38020]">{stat.detail}</div>
      </article>
    {/each}
  </section>

  <section class="space-y-4">
    <div class="flex items-end justify-between border-b border-white/8 pb-3">
      <div>
        <span class="font-mono text-[9px] uppercase tracking-[0.18em] text-[#f38020]">Appview stats</span>
        <h2 class="mt-1 font-sans text-[1.35rem] font-bold uppercase tracking-[-0.06em] text-white">Users and activity</h2>
      </div>
      {#if adminStats}
        <span class="font-mono text-[9px] uppercase tracking-wider text-zinc-500">
          Updated {formatDate(adminStats.generatedAt)}
        </span>
      {/if}
    </div>

    {#if isLoading && !adminStats}
      <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-5 animate-pulse">
        {#each Array(5) as _}
          <div class="surface-card-soft rounded-[1rem] p-4">
            <div class="mx-auto h-3 w-20 rounded bg-zinc-800"></div>
            <div class="mx-auto mt-3 h-8 w-14 rounded bg-zinc-800"></div>
          </div>
        {/each}
      </div>
    {:else if adminStats}
      <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <article class="surface-card-soft rounded-[1rem] p-4 text-center">
          <div class="font-mono text-[8.5px] uppercase tracking-[0.18em] text-[#b7becf]">Live users</div>
          <div class="mt-2 font-sans text-[1.8rem] font-bold leading-none tracking-[-0.06em] text-[#f38020]">{formatNumber(adminStats.users.live)}</div>
          <div class="mt-1 text-[11px] text-zinc-500">active in 5 min</div>
        </article>
        <article class="surface-card-soft rounded-[1rem] p-4 text-center">
          <div class="font-mono text-[8.5px] uppercase tracking-[0.18em] text-[#b7becf]">Users 24h</div>
          <div class="mt-2 font-sans text-[1.8rem] font-bold leading-none tracking-[-0.06em] text-white">{formatNumber(adminStats.users.last24h)}</div>
          <div class="mt-1 text-[11px] text-zinc-500">unique active</div>
        </article>
        <article class="surface-card-soft rounded-[1rem] p-4 text-center">
          <div class="font-mono text-[8.5px] uppercase tracking-[0.18em] text-[#b7becf]">Users 7d</div>
          <div class="mt-2 font-sans text-[1.8rem] font-bold leading-none tracking-[-0.06em] text-white">{formatNumber(adminStats.users.last7d)}</div>
          <div class="mt-1 text-[11px] text-zinc-500">unique active</div>
        </article>
        <article class="surface-card-soft rounded-[1rem] p-4 text-center">
          <div class="font-mono text-[8.5px] uppercase tracking-[0.18em] text-[#b7becf]">Users 30d</div>
          <div class="mt-2 font-sans text-[1.8rem] font-bold leading-none tracking-[-0.06em] text-white">{formatNumber(adminStats.users.last30d)}</div>
          <div class="mt-1 text-[11px] text-zinc-500">{formatNumber(adminStats.users.total)} total seen</div>
        </article>
        <article class="surface-card-soft rounded-[1rem] p-4 text-center">
          <div class="font-mono text-[8.5px] uppercase tracking-[0.18em] text-[#b7becf]">Activity 24h</div>
          <div class="mt-2 font-sans text-[1.8rem] font-bold leading-none tracking-[-0.06em] text-white">{formatNumber(adminStats.windows.activity.last24h)}</div>
          <div class="mt-1 text-[11px] text-zinc-500">tracked events</div>
        </article>
      </div>

      <div class="grid gap-3 md:grid-cols-3">
        <article class="surface-card rounded-[1rem] p-4">
          <div class="flex items-center justify-between">
            <div class="font-mono text-[9px] uppercase tracking-[0.18em] text-[#f38020]">Logs</div>
            <div class="font-sans text-[1.6rem] font-bold leading-none text-white">{formatNumber(adminStats.totals.logs)}</div>
          </div>
          <div class="mt-4 grid grid-cols-3 gap-2 text-center">
            <div class="rounded-[0.75rem] bg-white/[0.04] p-2"><div class="font-bold text-white">{formatNumber(adminStats.windows.logs.last24h)}</div><div class="font-mono text-[8px] uppercase text-zinc-500">24h</div></div>
            <div class="rounded-[0.75rem] bg-white/[0.04] p-2"><div class="font-bold text-white">{formatNumber(adminStats.windows.logs.last7d)}</div><div class="font-mono text-[8px] uppercase text-zinc-500">7d</div></div>
            <div class="rounded-[0.75rem] bg-white/[0.04] p-2"><div class="font-bold text-white">{formatNumber(adminStats.windows.logs.last30d)}</div><div class="font-mono text-[8px] uppercase text-zinc-500">30d</div></div>
          </div>
        </article>

        <article class="surface-card rounded-[1rem] p-4">
          <div class="flex items-center justify-between">
            <div class="font-mono text-[9px] uppercase tracking-[0.18em] text-[#f38020]">Messages</div>
            <div class="font-sans text-[1.6rem] font-bold leading-none text-white">{formatNumber(adminStats.totals.messages)}</div>
          </div>
          <div class="mt-4 grid grid-cols-3 gap-2 text-center">
            <div class="rounded-[0.75rem] bg-white/[0.04] p-2"><div class="font-bold text-white">{formatNumber(adminStats.windows.messages.last24h)}</div><div class="font-mono text-[8px] uppercase text-zinc-500">24h</div></div>
            <div class="rounded-[0.75rem] bg-white/[0.04] p-2"><div class="font-bold text-white">{formatNumber(adminStats.windows.messages.last7d)}</div><div class="font-mono text-[8px] uppercase text-zinc-500">7d</div></div>
            <div class="rounded-[0.75rem] bg-white/[0.04] p-2"><div class="font-bold text-white">{formatNumber(adminStats.windows.messages.last30d)}</div><div class="font-mono text-[8px] uppercase text-zinc-500">30d</div></div>
          </div>
        </article>

        <article class="surface-card rounded-[1rem] p-4">
          <div class="flex items-center justify-between">
            <div class="font-mono text-[9px] uppercase tracking-[0.18em] text-[#f38020]">Lobbies</div>
            <div class="font-sans text-[1.6rem] font-bold leading-none text-white">{formatNumber(adminStats.totals.lobbies)}</div>
          </div>
          <div class="mt-4 grid grid-cols-3 gap-2 text-center">
            <div class="rounded-[0.75rem] bg-white/[0.04] p-2"><div class="font-bold text-white">{formatNumber(adminStats.windows.lobbies.last24h)}</div><div class="font-mono text-[8px] uppercase text-zinc-500">24h</div></div>
            <div class="rounded-[0.75rem] bg-white/[0.04] p-2"><div class="font-bold text-white">{formatNumber(adminStats.windows.lobbies.last7d)}</div><div class="font-mono text-[8px] uppercase text-zinc-500">7d</div></div>
            <div class="rounded-[0.75rem] bg-white/[0.04] p-2"><div class="font-bold text-white">{formatNumber(adminStats.windows.lobbies.last30d)}</div><div class="font-mono text-[8px] uppercase text-zinc-500">30d</div></div>
          </div>
        </article>
      </div>
    {/if}
  </section>

  {#if adminStats}
    <section class="surface-card rounded-[1rem] p-4">
      <div class="flex flex-col gap-2 border-b border-white/8 pb-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span class="font-mono text-[9px] uppercase tracking-[0.18em] text-[#f38020]">Detailed log</span>
          <h2 class="mt-1 font-sans text-[1.25rem] font-bold uppercase tracking-[-0.06em] text-white">Every tracked activity</h2>
        </div>
        <span class="font-mono text-[9px] uppercase tracking-wider text-zinc-500">
          Showing latest {adminStats.activity.length}
        </span>
      </div>

      <div class="mt-4 max-h-[34rem] space-y-2 overflow-y-auto pr-1">
        {#if adminStats.activity.length === 0}
          <p class="text-[13px] text-[#bfc9c4]">No activity has been recorded yet.</p>
        {:else}
          {#each adminStats.activity as entry}
            <article class="rounded-[0.9rem] border border-white/8 bg-white/[0.03] p-3">
              <div class="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div class="min-w-0">
                  <div class="flex flex-wrap items-center gap-2">
                    <span class="rounded-full border border-[#f38020]/20 bg-[#f38020]/10 px-2 py-0.5 font-mono text-[8px] uppercase tracking-wider text-[#f38020]">
                      {activityKindLabels[entry.kind]}
                    </span>
                    <span class="font-mono text-[9px] uppercase tracking-wider text-zinc-500">{formatDate(entry.createdAt)}</span>
                  </div>
                  <div class="mt-2 font-sans text-[13px] font-semibold text-white">{entry.title}</div>
                  {#if entry.detail}
                    <p class="mt-1 line-clamp-2 text-[12px] leading-relaxed text-[#bfc9c4]">{entry.detail}</p>
                  {/if}
                  {#if entry.subjectId}
                    <div class="mt-1 break-all font-mono text-[9px] text-zinc-500">{subjectShortId(entry.subjectId)}</div>
                  {/if}
                </div>
                <div class="shrink-0 text-left sm:text-right">
                  <div class="font-mono text-[9px] uppercase tracking-wider text-zinc-500">Actor</div>
                  <div class="mt-1 max-w-[16rem] truncate text-[12px] text-white">{entry.actor || entry.actorDid || 'Unknown'}</div>
                  {#if entry.actorDid && entry.actorDid !== entry.actor}
                    <div class="mt-1 max-w-[16rem] truncate font-mono text-[9px] text-zinc-500">{entry.actorDid}</div>
                  {/if}
                </div>
              </div>
            </article>
          {/each}
        {/if}
      </div>
    </section>
  {/if}

  <section class="grid gap-7 xl:grid-cols-[minmax(0,1.45fr)_minmax(20rem,0.55fr)]">
    <div class="space-y-4">
      <div class="flex items-end justify-between border-b border-white/8 pb-3">
        <div>
          <span class="font-mono text-[9px] uppercase tracking-[0.18em] text-[#f38020]">Queue</span>
          <h2 class="mt-1 font-sans text-[1.45rem] font-bold uppercase tracking-[-0.06em] text-white">Reports queue</h2>
        </div>
        <span class="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 font-mono text-[9px] uppercase tracking-wider text-zinc-400">
          {openPostReports.length} open
        </span>
      </div>

      {#if isLoading}
        <div class="space-y-3 animate-pulse">
          {#each Array(3) as _}
            <div class="surface-card-soft rounded-[1rem] p-4">
              <div class="h-4 w-40 rounded bg-zinc-800"></div>
              <div class="mt-3 h-12 rounded bg-zinc-800"></div>
            </div>
          {/each}
        </div>
      {:else if openPostReports.length === 0}
        <article class="surface-card-soft rounded-[1rem] p-8 text-center">
          <span class="material-symbols-outlined text-[30px] text-zinc-600">verified_user</span>
          <h3 class="mt-3 font-sans text-[15px] font-bold uppercase tracking-tight text-white">No open reports</h3>
          <p class="mx-auto mt-2 max-w-sm text-[13px] leading-relaxed text-[#bfc9c4]">
            New reports will appear here. Ignored or deleted reports move to the archive below.
          </p>
        </article>
      {:else}
        <div class="space-y-3">
          {#each openPostReports as report}
            <article class="overflow-hidden rounded-md border border-white/10 bg-[#151923] shadow-[0_18px_60px_rgba(0,0,0,0.22)]">
              <div class="grid gap-0 lg:grid-cols-[minmax(0,1fr)_11rem]">
                <div class="min-w-0 space-y-4 p-4 sm:p-5">
                  <div class="flex flex-wrap items-center gap-2">
                    <span class="rounded-full border border-[#f38020]/20 bg-[#f38020]/10 px-2.5 py-1 font-mono text-[8.5px] uppercase tracking-wider text-[#f38020]">
                      {report.status}
                    </span>
                    <span class="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 font-mono text-[8.5px] uppercase tracking-wider text-zinc-400">
                      {getSubjectLabel(report)}
                    </span>
                    <span class="font-mono text-[9px] uppercase tracking-wider text-zinc-500">
                      {formatDate(report.createdAt)}
                    </span>
                  </div>

                  <div class="grid gap-3 sm:grid-cols-3">
                    <div class="rounded-[0.85rem] border border-white/8 bg-black/15 p-3">
                      <div class="font-mono text-[8px] uppercase tracking-[0.18em] text-[#7e869a]">Content</div>
                      <div class="mt-1 font-sans text-[13px] font-semibold text-white">{getPreviewTitle(report)}</div>
                    </div>
                    <div class="rounded-[0.85rem] border border-white/8 bg-black/15 p-3">
                      <div class="font-mono text-[8px] uppercase tracking-[0.18em] text-[#7e869a]">Context</div>
                      <div class="mt-1 break-all font-sans text-[13px] font-semibold text-white">{getReportContext(report)}</div>
                    </div>
                    <div class="rounded-[0.85rem] border border-white/8 bg-black/15 p-3">
                      <div class="font-mono text-[8px] uppercase tracking-[0.18em] text-[#7e869a]">Author</div>
                      <div class="mt-1 break-all font-sans text-[13px] font-semibold text-white">{getReportedAuthor(report)}</div>
                    </div>
                  </div>

                  <div class="rounded-[1rem] border border-white/8 bg-[#0b0f15] p-4">
                    {#if getPreviewBody(report)}
                      <div class="space-y-3">
                        <div>
                          <div class="font-mono text-[8px] uppercase tracking-[0.18em] text-[#7e869a]">Reported content</div>
                          <p class="mt-2 whitespace-pre-wrap rounded-[0.85rem] border border-white/8 bg-white/[0.03] p-3 text-[15px] leading-relaxed text-white">{getPreviewBody(report)}</p>
                        </div>
                        <div class="grid gap-2 text-[11px] text-[#a7b0c2] sm:grid-cols-3">
                          {#if getReportPreview(report).value?.status}
                            <span>Status: {getReportPreview(report).value.status}</span>
                          {/if}
                          {#if getReportPreview(report).value?.rating}
                            <span>Rating: {getReportPreview(report).value.rating}/10</span>
                          {/if}
                          {#if getReportPreview(report).value?.platform}
                            <span>Platform: {getReportPreview(report).value.platform}</span>
                          {/if}
                        </div>
                        {#if getReportPreview(report).value}
                          <details class="rounded-[0.75rem] border border-white/8 bg-black/20 p-3">
                            <summary class="cursor-pointer font-mono text-[9px] uppercase tracking-wider text-zinc-400">Raw record</summary>
                            <pre class="mt-3 max-h-56 overflow-auto whitespace-pre-wrap break-words text-[11px] leading-relaxed text-zinc-300">{JSON.stringify(getReportPreview(report).value, null, 2)}</pre>
                          </details>
                        {/if}
                      </div>
                    {:else}
                      <p class="text-[12px] text-zinc-500">{getReportContentStatus(report)}</p>
                    {/if}
                  </div>

                  {#if report.description}
                    <p class="rounded-[0.8rem] border border-amber-300/15 bg-amber-300/[0.08] p-3 text-[12.5px] leading-relaxed text-amber-100">
                      <span class="mb-1 block font-mono text-[8px] uppercase tracking-[0.18em] text-amber-200/70">Reporter note</span>
                      {report.description}
                    </p>
                  {:else}
                    <p class="text-[12px] italic text-zinc-500">No reporter note was provided.</p>
                  {/if}

                  <div class="flex flex-wrap gap-2 text-[11px] text-[#a7b0c2]">
                    {#if report.reporterDid}
                      <span class="break-all">Reporter: {report.reporterDid}</span>
                    {/if}
                    {#if report.reportedUserDid}
                      <span class="break-all">Reported user: {report.reportedUserDid}</span>
                    {/if}
                  </div>
                </div>

                <div class="flex shrink-0 flex-row flex-wrap gap-2 border-t border-white/8 bg-black/20 p-4 lg:flex-col lg:border-l lg:border-t-0">
                  {#if getSkylogRecordHref(report)}
                    <a
                      href={getSkylogRecordHref(report)}
                      class="rounded-full border border-white/10 bg-white/5 px-3 py-2 text-center font-mono text-[9px] font-bold uppercase tracking-wider text-[#bfc9c4] transition-colors hover:border-white/20 hover:text-white"
                    >
                      Open
                    </a>
                  {/if}
                  <button
                    type="button"
                    onclick={() => moderatePostReport(report)}
                    disabled={pendingReportId === report.id}
                    class="rounded-full border border-rose-400/25 bg-rose-500/10 px-3 py-2 font-mono text-[9px] font-bold uppercase tracking-wider text-rose-200 transition-colors hover:border-rose-300/50 hover:text-white disabled:opacity-50"
                  >
                    {pendingReportId === report.id ? 'Working' : 'Delete'}
                  </button>
                  <button
                    type="button"
                    onclick={() => updateReportArchiveStatus(report, 'dismissed')}
                    disabled={pendingReportId === report.id}
                    class="rounded-full border border-white/10 bg-white/5 px-3 py-2 font-mono text-[9px] font-bold uppercase tracking-wider text-[#bfc9c4] transition-colors hover:border-white/20 hover:text-white disabled:opacity-50"
                  >
                    Ignore
                  </button>
                </div>
              </div>
            </article>
          {/each}
        </div>
      {/if}

      <div class="mt-8 space-y-4">
        <div class="flex items-end justify-between border-b border-white/8 pb-3">
          <div>
            <span class="font-mono text-[9px] uppercase tracking-[0.18em] text-[#f38020]">Archive</span>
            <h2 class="mt-1 font-sans text-[1.25rem] font-bold uppercase tracking-[-0.06em] text-white">Handled reports</h2>
          </div>
          <span class="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 font-mono text-[9px] uppercase tracking-wider text-zinc-400">
            {archivedPostReports.length} archived
          </span>
        </div>

        {#if archivedPostReports.length === 0}
          <article class="surface-card-soft rounded-[1rem] p-5 text-[13px] text-[#bfc9c4]">
            No archived reports yet.
          </article>
        {:else}
          <div class="space-y-2">
            {#each archivedPostReports as report}
              <article class="rounded-[0.95rem] border border-white/8 bg-white/[0.03] p-3">
                <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div class="min-w-0">
                    <div class="flex flex-wrap items-center gap-2">
                      <span class="rounded-full border border-white/10 px-2 py-0.5 font-mono text-[8px] uppercase tracking-wider text-zinc-400">{report.status}</span>
                      <span class="font-mono text-[9px] uppercase tracking-wider text-zinc-500">{formatDate(report.createdAt)}</span>
                    </div>
                    <div class="mt-2 font-sans text-[13px] font-semibold text-white">{getPreviewTitle(report)}</div>
                    <div class="mt-1 break-all font-mono text-[9px] text-zinc-500">{subjectShortId(report.subjectId)}</div>
                  </div>
                  <button
                    type="button"
                    onclick={() => updateReportArchiveStatus(report, 'open')}
                    disabled={pendingReportId === report.id}
                    class="shrink-0 rounded-full border border-[#f38020]/25 bg-[#f38020]/10 px-3 py-2 font-mono text-[9px] font-bold uppercase tracking-wider text-[#f38020] transition-colors hover:border-[#f38020]/50 hover:text-white disabled:opacity-50"
                  >
                    Restore
                  </button>
                </div>
              </article>
            {/each}
          </div>
        {/if}
      </div>
    </div>

    <aside class="space-y-4">
      <section class="surface-card rounded-[1rem] p-4">
        <div class="font-mono text-[9px] uppercase tracking-[0.18em] text-[#f38020]">Recent actions</div>
        <div class="mt-4 space-y-3">
          {#if moderationActions.length === 0}
            <p class="text-[13px] text-[#bfc9c4]">No moderation actions recorded yet.</p>
          {:else}
            {#each moderationActions.slice(0, 6) as action}
              <div class="rounded-[0.85rem] border border-white/8 bg-white/[0.03] p-3">
                <div class="font-sans text-[13px] font-semibold text-white">{action.action} · {action.subjectType}</div>
                <div class="mt-1 break-all font-mono text-[9px] text-zinc-500">{subjectShortId(action.subjectId)}</div>
                <div class="mt-2 text-[10px] text-[#bfc9c4]">{formatDate(action.createdAt)}</div>
              </div>
            {/each}
          {/if}
        </div>
      </section>

      <section class="surface-card rounded-[1rem] p-4">
        <div class="font-mono text-[9px] uppercase tracking-[0.18em] text-[#f38020]">Audit log</div>
        <div class="mt-4 space-y-3">
          {#if auditEntries.length === 0}
            <p class="text-[13px] text-[#bfc9c4]">No audit events recorded yet.</p>
          {:else}
            {#each auditEntries.slice(0, 8) as entry}
              <div class="rounded-[0.85rem] border border-white/8 bg-white/[0.03] p-3">
                <div class="font-sans text-[13px] font-semibold text-white">{entry.eventType}</div>
                {#if entry.subjectId}
                  <div class="mt-1 break-all font-mono text-[9px] text-zinc-500">{subjectShortId(entry.subjectId)}</div>
                {/if}
                <div class="mt-2 text-[10px] text-[#bfc9c4]">{formatDate(entry.createdAt)}</div>
              </div>
            {/each}
          {/if}
        </div>
      </section>

      <section class="surface-card rounded-[1rem] p-4">
        <div class="font-mono text-[9px] uppercase tracking-[0.18em] text-[#f38020]">Managed records</div>
        <div class="mt-4 space-y-3">
          {#if managedRecords.length === 0}
            <p class="text-[13px] text-[#bfc9c4]">No managed records yet.</p>
          {:else}
            {#each managedRecords.slice(0, 6) as record}
              <div class="rounded-[0.85rem] border border-white/8 bg-white/[0.03] p-3">
                <div class="flex items-center justify-between gap-2">
                  <div class="font-sans text-[13px] font-semibold text-white">{record.subjectType}</div>
                  <span class="rounded-full border border-white/10 px-2 py-0.5 font-mono text-[8px] uppercase tracking-wider text-zinc-400">
                    {record.moderationState || 'active'}
                  </span>
                </div>
                <div class="mt-1 break-all font-mono text-[9px] text-zinc-500">{subjectShortId(record.uri)}</div>
              </div>
            {/each}
          {/if}
        </div>
      </section>
    </aside>
  </section>
</div>
