<script lang="ts">
  import { page } from '$app/state';
  import Skeletons from '$lib/components/Skeletons.svelte';
  import { auth } from '$lib/atproto/auth.svelte';
  import GameCard from '$lib/components/GameCard.svelte';
  import FeedItem from '$lib/components/FeedItem.svelte';
  import EditSocialsModal from '$lib/components/EditSocialsModal.svelte';
  import ProfileHeader from '$lib/components/profile/ProfileHeader.svelte';
  import ProfileStats from '$lib/components/profile/ProfileStats.svelte';
  import ProfileTimeline from '$lib/components/profile/ProfileTimeline.svelte';
  import ProfileLibraryView from '$lib/components/profile/ProfileLibraryView.svelte';
  import { toast } from '$lib/toast.svelte';
  import { onMount } from 'svelte';
  import { getSocials, saveSocials, type SocialsRecord } from '$lib/atproto/socials.svelte';
  import { resolveAvatar } from '$lib/avatar';
  import { SKYLOG_COLLECTIONS } from '$lib/atproto/collections';
  import { resolveLiveBlueskyPostUrls } from '$lib/atproto/blueskyPostLinks';
  import { registerManagedAtprotoRecord, deleteManagedGameLog } from '$lib/atproto/managedRecords';
  import { preserveReviewShareReferences } from '$lib/atproto/reviewDeletion';
  import { createEmptyHiddenSubjectMap, loadHiddenSubjectMap, type HiddenSubjectMap } from '$lib/moderation/client';

  let { data } = $props();
  const handle = $derived(page.params.handle as string);
  const initialSnapshot = (() => {
    const current = data;
    return {
      profile: current.initialProfile ?? null,
      userLogs: Array.isArray(current.initialUserLogs) ? current.initialUserLogs : [],
      socials: (current.initialSocials ?? {}) as SocialsRecord,
      resolvedGamesMetadata: Array.isArray(current.initialResolvedGamesMetadata)
        ? current.initialResolvedGamesMetadata
        : [],
      hasBootstrap: Boolean(current.hasInitialProfileBootstrap)
    };
  })();
  
  // Real-time profile state
  let profile = $state<any>(initialSnapshot.profile);
  let userLogs = $state<any[]>(initialSnapshot.userLogs);
  let isLoadingProfile = $state(!initialSnapshot.hasBootstrap);
  let activeTab = $state<'completed' | 'playing' | 'backlog' | 'wishlist' | 'stats' | 'timeline'>('timeline');
  let libraryView = $state<'grid' | 'list'>('list');
  let revealedSpoilers = $state(new Set<string>());
  let pendingDeleteUri = $state<string | null>(null);
  let editingLog = $state<any | null>(null);
  let isEditLogModalOpen = $state(false);
  let LoggingModal = $state<any>(null);
  let hiddenSubjects = $state<HiddenSubjectMap>(createEmptyHiddenSubjectMap());

  // Gaming socials state
  let socials = $state<SocialsRecord | null>(initialSnapshot.socials);
  let isEditSocialsOpen = $state(false);

  const hasAnySocials = $derived(
    !!(socials &&
      (
        socials.discord ||
        socials.psn ||
        socials.xbox ||
        socials.steam ||
        socials.nintendo ||
        socials.epic ||
        socials.riot ||
        socials.battleNet
      ))
  );

  function copyToClipboard(text: string | undefined, label: string) {
    if (!text) return;
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(text);
      toast.show(`${label} username copied!`, 'success');
    }
  }

  function getSteamLink(val: string): string {
    if (!val) return '';
    if (val.startsWith('https://steamcommunity.com/')) return val;
    if (/^\d+$/.test(val)) return `https://steamcommunity.com/profiles/${val}`;
    return `https://steamcommunity.com/id/${val}`;
  }

  function toggleSpoilerReveal(id: string) {
    if (revealedSpoilers.has(id)) {
      revealedSpoilers.delete(id);
    } else {
      revealedSpoilers.add(id);
    }
    revealedSpoilers = new Set(revealedSpoilers);
  }

  function parseAtUri(uri: string | undefined) {
    if (!uri?.startsWith('at://')) return null;

    const parts = uri.replace('at://', '').split('/');
    if (parts.length < 3) return null;

    return {
      repo: parts[0],
      collection: parts[1],
      rkey: parts[2]
    };
  }

  function isEditableLog(log: any) {
    const parsed = parseAtUri(log?.id);
    return !!(
      isOwnProfile &&
      auth.user?.authenticated &&
      log?.isCustomRecord &&
      parsed?.collection === SKYLOG_COLLECTIONS.gameLog
    );
  }

  function getLogByUri(uri: string) {
    return userLogs.find((log) => log.id === uri);
  }

  async function loadLoggingModal() {
    LoggingModal ??= (await import('$lib/components/LoggingModal.svelte')).default;
  }

  async function openEditLog(log: any) {
    if (!isEditableLog(log)) return;

    pendingDeleteUri = null;
    editingLog = log;
    await loadLoggingModal();
    isEditLogModalOpen = true;
  }

  function openEditLogByUri(uri: string) {
    const log = getLogByUri(uri);
    if (log) openEditLog(log);
  }

  function getEditModalGame(log: any) {
    if (!log) return null;

    const match = resolvedGamesMetadata.find((game) => String(game.id) === String(log.game?.id));
    return {
      id: log.game?.id || '',
      title: log.game?.title || 'Gaming Session',
      coverUrl: log.game?.coverUrl,
      platforms: match?.platforms || []
    };
  }

  function getEditInitialData(log: any) {
    return {
      status: log?.status || 'completed',
      rating: log?.rating || 0,
      review: log?.review || '',
      spoiler: log?.spoiler || false,
      recommended: log?.recommended ?? null,
      difficulty: log?.difficulty || '',
      replayCount: log?.replayCount ?? null,
      wouldReplay: log?.wouldReplay ?? null,
      mood: log?.mood || '',
      startDate: log?.startDate || null,
      endDate: log?.endDate || log?.completionDate || null,
      completionDate: log?.completionDate || null,
      hoursPlayed: log?.hoursPlayed ?? null,
      shareToBluesky: false,
      platform: log?.platform || ''
    };
  }

  const editModalGame = $derived.by(() => getEditModalGame(editingLog));
  const editInitialData = $derived.by(() => getEditInitialData(editingLog));

  async function saveEditedLog(logData: {
    status: 'playing' | 'completed' | 'dropped' | 'backlog' | 'wishlist';
    rating: number;
    review: string;
    spoiler: boolean;
    recommended: boolean | null;
    difficulty: string;
    replayCount: number | null;
    wouldReplay: boolean | null;
    mood: string;
    startDate: string | null;
    endDate: string | null;
    completionDate: string | null;
    hoursPlayed: number | null;
    shareToBluesky: boolean;
    platform: string;
  }) {
    if (!editingLog || !auth.user?.authenticated) return;

    const parsed = parseAtUri(editingLog.id);
    if (!parsed || parsed.collection !== SKYLOG_COLLECTIONS.gameLog) {
      toast.show('This entry cannot be edited.', 'error');
      return;
    }

    const updatedAt = new Date().toISOString();
    let record = {
      $type: SKYLOG_COLLECTIONS.gameLog,
      gameId: editingLog.game.id,
      gameTitle: editingLog.game.title,
      gamePoster: editingLog.game.coverUrl,
      status: logData.status,
      rating: logData.rating > 0 ? logData.rating : undefined,
      review: logData.review || undefined,
      spoiler: logData.spoiler || undefined,
      recommended: logData.recommended ?? undefined,
      difficulty: logData.difficulty || undefined,
      replayCount: logData.replayCount || undefined,
      wouldReplay: logData.wouldReplay ?? undefined,
      mood: logData.mood || undefined,
      startDate: logData.startDate || undefined,
      endDate: logData.endDate || undefined,
      completionDate: logData.endDate || logData.completionDate || undefined,
      hoursPlayed: logData.status === 'wishlist' ? undefined : logData.hoursPlayed || undefined,
      platform: logData.platform || undefined,
      tags: Array.isArray(editingLog.tags) ? editingLog.tags : undefined,
      createdAt: editingLog.createdAt || updatedAt,
      blueskyPostUri: editingLog.blueskyPostUri,
      blueskyPostCid: editingLog.blueskyPostCid,
      blueskyReplyUri: editingLog.blueskyReplyUri,
      blueskyReplyCid: editingLog.blueskyReplyCid,
      updatedAt
    };

    // Snapshot state for potential rollback
    const previousUserLogs = [...userLogs];

    // Optimistically update the log entry inside the local userLogs array
    userLogs = userLogs.map((log) => {
      if (log.id !== editingLog?.id) return log;

      return {
        ...log,
        game: {
          ...log.game,
          title: editingLog.game.title,
          coverUrl: editingLog.game.coverUrl
        },
        status: logData.status,
        rating: logData.rating > 0 ? logData.rating : undefined,
        review: logData.review || '',
        spoiler: logData.spoiler,
        recommended: logData.recommended ?? undefined,
        difficulty: logData.difficulty || undefined,
        replayCount: logData.replayCount || undefined,
        wouldReplay: logData.wouldReplay ?? undefined,
        mood: logData.mood || undefined,
        startDate: logData.startDate || undefined,
        endDate: logData.endDate || undefined,
        completionDate: logData.endDate || logData.completionDate || undefined,
        hoursPlayed: logData.status === 'wishlist' ? undefined : logData.hoursPlayed || undefined,
        platform: logData.platform || undefined,
        tags: Array.isArray(editingLog.tags) ? editingLog.tags : log.tags,
        createdAt: editingLog.createdAt || log.createdAt,
        updatedAt,
        isCustomRecord: true
      };
    });

    const cachedEditingLog = editingLog;
    editingLog = null;
    isEditLogModalOpen = false;

    try {
      // Preserve the PDS references, including shares that have not appeared
      // in the displayed profile yet. Editing must not orphan a Bluesky post.
      const source = await auth.agent.com.atproto.repo.getRecord({
        repo: auth.user.did, collection: SKYLOG_COLLECTIONS.gameLog, rkey: parsed.rkey
      });
      const sourceValue = source.data.value as Record<string, any>;
      record = preserveReviewShareReferences(sourceValue, record);
      const result = await auth.agent.api.com.atproto.repo.putRecord({
        repo: auth.user.did,
        collection: SKYLOG_COLLECTIONS.gameLog,
        rkey: parsed.rkey,
        record
      });
      await registerManagedAtprotoRecord({
        uri: cachedEditingLog.id,
        cid: result.data.cid,
        subjectType: 'game_log',
        recordValue: record,
        createdAt: cachedEditingLog.createdAt || updatedAt
      });

      // Update with the correct cid returned from the repository write
      userLogs = userLogs.map((log) => {
        if (log.id !== cachedEditingLog.id) return log;
        return {
          ...log,
          cid: result.data.cid || log.cid
        };
      });

      toast.show('Entry updated.', 'success');
    } catch (e: any) {
      console.error('Failed to edit profile entry:', e);
      // Revert optimistic updates on error
      userLogs = previousUserLogs;
      toast.show(`Failed to update entry: ${e.message || e}`, 'error');
    }
  }

  async function handleDeleteLog(uri: string) {
    if (!auth.user || !auth.user.authenticated || !isOwnProfile || !uri?.startsWith('at://')) return;

    if (pendingDeleteUri !== uri) {
      pendingDeleteUri = uri;
      return;
    }

    pendingDeleteUri = null;

    const userDid = auth.user.did;

    // Snapshot state for potential rollback
    const previousUserLogs = [...userLogs];

    // Optimistically update list
    userLogs = userLogs.filter((log) => log.id !== uri);

    try {
      const logToDelete = previousUserLogs.find((log) => log.id === uri || log.uri === uri);
      await deleteManagedGameLog(uri, logToDelete || {});

      toast.show('Entry deleted.', 'success');
    } catch (e: any) {
      console.error('Failed to delete profile entry:', e);
      // Revert optimistic update on error
      userLogs = previousUserLogs;
      toast.show(`Failed to delete entry: ${e.message || e}`, 'error');
    }
  }

  function removeTimelineEntry(uri: string) {
    const previousLogs = [...userLogs];
    userLogs = userLogs.filter((log) => log.id !== uri);
    if (pendingDeleteUri === uri) {
      pendingDeleteUri = null;
    }
    // Return revert callback for optimistic handling
    return () => {
      userLogs = previousLogs;
    };
  }

  function removeAdminTimelineEntry(uri: string) {
    return removeTimelineEntry(uri);
  }

  const profileTabs = [
    { key: 'timeline', label: 'Timeline' },
    { key: 'completed', label: 'Completed' },
    { key: 'playing', label: 'Playing' },
    { key: 'backlog', label: 'Backlog' },
    { key: 'wishlist', label: 'Wishlist' },
    { key: 'stats', label: 'Stats' },
  ] as const;

  const orderedProfileTabs = $derived.by(() => {
    const tabOrder = ['timeline', 'stats', 'completed', 'playing', 'backlog', 'wishlist'];
    return [...profileTabs].sort((a, b) => tabOrder.indexOf(a.key) - tabOrder.indexOf(b.key));
  });

  const currentYear = new Date().getFullYear();

  // Batch details resolution for Stats Wrapped
  let isLoadingStats = $state(false);
  let resolvedGamesMetadata = $state<any[]>(initialSnapshot.resolvedGamesMetadata);
  let resolvedMetadataKey = initialSnapshot.resolvedGamesMetadata.length > 0 ? 'bootstrap' : '';

  // Retrieve cached goal and run initial fetches
  onMount(() => {
    loadHiddenSubjectMap().then((map) => {
      hiddenSubjects = map;
      userLogs = userLogs.filter((log) => !map.byId.has(log.id));
    });
  });

  $effect(() => {
    const hiddenIds = hiddenSubjects.byId;
    if (hiddenIds.size > 0) {
      const visibleLogs = userLogs.filter((log) => !hiddenIds.has(log.id));
      if (visibleLogs.length !== userLogs.length) userLogs = visibleLogs;
    }
  });

  $effect(() => {
    if (!initialSnapshot.hasBootstrap && handle) {
      loadProfileAndFeed();
    }
  });

  $effect(() => {
    if (activeTab !== 'stats') return;
    if (isLoadingStats) return;

    const metadataKey = getStatsGameIds().join(',');
    if (metadataKey === resolvedMetadataKey) return;

    resolvedMetadataKey = metadataKey;
    void resolveBatchMetadata(metadataKey);
  });

  function getStatsGameIds() {
    return Array.from(
      new Set(
        userLogs
          .map(log => String(log.game?.id || '').trim())
          .filter(Boolean)
      )
    );
  }

  async function resolveBatchMetadata(metadataKey = getStatsGameIds().join(',')) {
    const gameIds = metadataKey ? metadataKey.split(',').filter(Boolean) : [];

    if (gameIds.length === 0) {
      if (resolvedGamesMetadata.length > 0) resolvedGamesMetadata = [];
      return;
    }

    isLoadingStats = true;
    try {
      const queryIds = gameIds.slice(0, 50);
      const res = await fetch(`/api/igdb/batch?ids=${queryIds.join(',')}`);
      if (res.ok) {
        resolvedGamesMetadata = await res.json();
      }
    } catch (err) {
      console.error("Failed to batch resolve game metadata for stats:", err);
    } finally {
      isLoadingStats = false;
    }
  }

  const isOwnProfile = $derived(
    !!(auth.user && 
    (auth.user.handle.toLowerCase() === handle.toLowerCase() || 
     auth.user.did.toLowerCase() === handle.toLowerCase()))
  );

  // Calculate total playtime this year
  const playtimeStats = $derived.by(() => {
    let totalCustom = 0;

    userLogs.forEach(log => {
      try {
        const logYear = new Date(log.createdAt).getFullYear();
        if (logYear !== currentYear) return;
      } catch {
        return;
      }

      if (log.hoursPlayed !== undefined && log.hoursPlayed !== null) {
        totalCustom += log.hoursPlayed;
      }
    });

    return {
      custom: totalCustom,
      estimated: 0,
      total: totalCustom,
      fallbackCount: 0
    };
  });

  function findBestGameMatch(text: string, cid: string, customCoverUrl?: string): { id: string; title: string; coverUrl?: string } {
    const formatRegex = /(?:🎮\s*Playing:|🏆\s*Completed:|❌\s*Dropped:|📥\s*Added\s+to\s+Backlog:|📥\s*Added\s+to\s+Wishlist:|🎮\s*Logged:)\s*([^⭐\n\.\!\?]+)/i;
    const match = text.match(formatRegex);
    
    if (match) {
      const extractedTitle = match[1].trim();
      return {
        id: `custom_${cid}`,
        title: extractedTitle,
        coverUrl: customCoverUrl
      };
    }

    return {
      id: `custom_${cid}`,
      title: "Gaming Session",
      coverUrl: customCoverUrl
    };
  }

  function isLobbyAnnouncementText(text: string) {
    const lower = String(text || '').toLowerCase();
    return (
      lower.includes('skylog lobby:') ||
      lower.includes('#skylog-lobby') ||
      lower.includes('-lobby') ||
      lower.includes('social.skylog.group.lobby')
    );
  }

  async function loadProfileAndFeed() {
    isLoadingProfile = true;
    profile = null;
    try {
      const agent = auth.agent;
      
      const [profileRes, repoLogsRes] = await Promise.all([
        agent.getProfile({ actor: handle }),
        agent.api.com.atproto.repo.listRecords({
          repo: handle,
          collection: SKYLOG_COLLECTIONS.gameLog,
          limit: 100
        }).catch(err => {
          console.warn('Custom repo records not found or restricted:', err);
          return { data: { records: [] } };
        })
      ]);

      profile = profileRes.data;
      socials = await getSocials(profileRes.data.did || handle);
      const customLogs = repoLogsRes.data.records || [];
      const livePostUrls = await resolveLiveBlueskyPostUrls(
        customLogs.map((item: any) => item?.value?.blueskyPostUri),
        handle
      );
      const feedItems: any[] = [];

      const mappedCustom = customLogs.map((item: any) => {
        const val = item.value;
        const tags = Array.isArray(val.tags) ? val.tags : [];
        let gameId = String(val.gameId ?? '').trim();
        if (gameId && !gameId.startsWith('igdb-') && !gameId.startsWith('rawg-')) {
          gameId = `igdb-${gameId}`;
        }
        const platform = typeof val.platform === 'string' ? val.platform : undefined;
        const isSteamImport = tags.includes('import:steam') || platform?.trim().toLowerCase() === 'steam';
        return {
          id: item.uri,
          cid: item.cid || '',
          user: {
            handle: handle,
            displayName: profile.displayName || handle,
            avatar: resolveAvatar(profile.avatar, profile.displayName, handle)
          },
          game: {
            id: gameId,
            title: val.gameTitle,
            coverUrl: val.gamePoster
          },
          status: val.status,
          rating: val.rating,
          review: val.review || '',
          spoiler: val.spoiler || false,
          hoursPlayed: val.hoursPlayed,
          platform,
          startDate: val.startDate,
          endDate: val.endDate,
          completionDate: val.completionDate,
          recommended: val.recommended,
          difficulty: val.difficulty,
          replayCount: val.replayCount,
          wouldReplay: val.wouldReplay,
          mood: val.mood,
          tags,
          isImported: isSteamImport,
          importSource: isSteamImport ? 'Steam' : undefined,
          createdAt: val.createdAt || new Date().toISOString(),
          postUri: typeof val.blueskyPostUri === 'string' ? livePostUrls.get(val.blueskyPostUri) : undefined,
          blueskyPostUri: val.blueskyPostUri,
          blueskyPostCid: val.blueskyPostCid,
        blueskyReplyUri: val.blueskyReplyUri,
        blueskyReplyCid: val.blueskyReplyCid,
          repostCount: 0,
          likeCount: 0,
          viewerLike: undefined,
          viewerRepost: undefined,
          isCustomRecord: true
        };
      });

      const mappedFeed = feedItems.map(({ post }: any) => {
        const text = post.record.text || '';
        
        let rating: number | undefined = undefined;
        const rating10Match = text.match(/(\d+)\s*\/\s*10/);
        if (rating10Match) {
          rating = Math.min(10, Math.max(1, parseInt(rating10Match[1])));
        } else {
          const rating5Match = text.match(/(\d+)\s*\/\s*5/);
          if (rating5Match) {
            rating = Math.min(10, Math.max(1, parseInt(rating5Match[1]) * 2));
          } else {
            const stars = (text.match(/⭐/g) || []).length;
            if (stars > 0) {
              rating = Math.min(10, stars * 2);
            }
          }
        }

        let status: 'playing' | 'completed' | 'dropped' | 'backlog' | 'wishlist' = 'completed';
        const lower = text.toLowerCase();
        if (lower.includes('playing') || lower.includes('started') || lower.includes('stream')) {
          status = 'playing';
        } else if (lower.includes('wishlist')) {
          status = 'wishlist';
        } else if (lower.includes('backlog')) {
          status = 'backlog';
        } else if (lower.includes('dropped') || lower.includes('quit') || lower.includes('stopped')) {
          status = 'dropped';
        }

        let hoursPlayed: number | undefined = undefined;
        const hoursMatch = text.match(/(?:⏱️|playtime:|played:)\s*(\d+)\s*h/i);
        if (hoursMatch) {
          hoursPlayed = parseInt(hoursMatch[1]);
        }

        let recommended: boolean | undefined = undefined;
        const recMatch = text.match(/(?:👍\s*Recommended:|recommended:)\s*(yes|no|true|false)/i);
        if (recMatch) {
          recommended = recMatch[1].toLowerCase() === 'yes' || recMatch[1].toLowerCase() === 'true';
        }

        const diffMatch = text.match(/(?:⚔️\s*Difficulty:|difficulty:)\s*([^\n]+)/i);
        const difficulty = diffMatch?.[1]?.trim();

        let replayCount: number | undefined = undefined;
        const replayMatch = text.match(/(?:🔄\s*Replayed:|replays:)\s*(\d+)/i);
        if (replayMatch) {
          replayCount = parseInt(replayMatch[1]);
        }

        let wouldReplay: boolean | undefined = undefined;
        const wouldMatch = text.match(/(?:🔁\s*Would Replay:|would replay:)\s*(yes|no|true|false)/i);
        if (wouldMatch) {
          wouldReplay = wouldMatch[1].toLowerCase() === 'yes' || wouldMatch[1].toLowerCase() === 'true';
        }

        const moodMatch = text.match(/(?:✨\s*Vibe:|mood:)\s*([^\n]+)/i);
        const mood = moodMatch?.[1]?.trim();

        let customCoverUrl: string | undefined = undefined;
        if (
          post.embed && 
          (post.embed.$type === 'app.bsky.embed.images#view' || post.embed.images) &&
          Array.isArray(post.embed.images) && 
          post.embed.images.length > 0
        ) {
          customCoverUrl = post.embed.images[0].thumb || post.embed.images[0].fullsize;
        } else if (
          post.embed && 
          (post.embed.$type === 'app.bsky.embed.external#view' || post.embed.external) &&
          post.embed.external?.thumb
        ) {
          customCoverUrl = post.embed.external.thumb;
        }

        const matchedGame = findBestGameMatch(text, post.cid, customCoverUrl);

        return {
          id: post.uri,
          cid: post.cid || '',
          user: {
            handle: handle,
            displayName: profile.displayName || handle,
            avatar: resolveAvatar(profile.avatar, profile.displayName, handle)
          },
          game: {
            id: matchedGame.id,
            title: matchedGame.title,
            coverUrl: matchedGame.coverUrl
          },
          status,
          rating,
          review: text,
          spoiler: !!post.record?.spoiler || lower.includes('#spoiler') || lower.includes('[spoiler]') || lower.includes('contains spoiler') || lower.includes('contains spoilers'),
          hoursPlayed,
          platform: text.match(/(?:🎮\s*Platform:|platform:)\s*([^\n]+)/i)?.[1]?.trim(),
          recommended,
          difficulty,
          replayCount,
          wouldReplay,
          mood,
          tags: [],
          isImported: false,
          importSource: undefined,
          startDate: undefined,
          endDate: undefined,
          completionDate: undefined,
          createdAt: post.record.createdAt,
          postUri: `https://bsky.app/profile/${handle}/post/${post.uri.split('/').pop()}`,
          blueskyPostUri: undefined,
          blueskyPostCid: undefined,
          blueskyReplyUri: undefined,
          blueskyReplyCid: undefined,
          repostCount: post.repostCount || 0,
          likeCount: post.likeCount || 0,
          viewerLike: post.viewer?.like,
          viewerRepost: post.viewer?.repost,
          isCustomRecord: false
        };
      });

      const combined = [...mappedCustom];
      mappedFeed.forEach(feedLog => {
        const customMatch = combined.find(c => 
          c.game.title.toLowerCase().trim() === feedLog.game.title.toLowerCase().trim() && 
          c.status === feedLog.status
        );
        if (customMatch) {
          customMatch.postUri = feedLog.postUri;
          customMatch.likeCount = feedLog.likeCount;
          customMatch.repostCount = feedLog.repostCount;
          customMatch.viewerLike = feedLog.viewerLike;
          customMatch.viewerRepost = feedLog.viewerRepost;
        } else {
          combined.push(feedLog);
        }
      });

      userLogs = combined.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      
      if (activeTab === 'stats' && resolvedGamesMetadata.length === 0) {
        const metadataKey = getStatsGameIds().join(',');
        if (metadataKey !== resolvedMetadataKey) {
          resolvedMetadataKey = metadataKey;
          resolveBatchMetadata(metadataKey);
        }
      }
    } catch (e) {
      console.error('Failed to load profile details:', e);
      profile = {
        displayName: handle,
        handle: handle,
        avatar: resolveAvatar(undefined, handle, handle),
        description: 'A passionate gamer logging games natively on the decentralized web.',
        followersCount: 142,
        followsCount: 209
      };
      
      userLogs = [];
      socials = {};
    } finally {
      isLoadingProfile = false;
    }
  }

  async function handleSaveSocials(record: SocialsRecord) {
    if (!auth.user || !auth.user.authenticated) return;
    try {
      await saveSocials(auth.user.did, record);
      socials = record;
      toast.show('Socials updated successfully!', 'success');
    } catch (e: any) {
      toast.show(`Failed to save socials: ${e.message || e}`, 'error');
      throw e;
    }
  }

  async function openEditSocials() {
    if (!isOwnProfile) return;

    isEditSocialsOpen = true;

    if (!auth.user?.authenticated) {
      await auth.restorePromise;
    }

    if (!auth.user?.authenticated) return;

    try {
      socials = await getSocials(auth.user.did);
    } catch (e) {
      console.warn('Failed to refresh socials before editing:', e);
    }
  }

  const stats = $derived.by(() => {
    const total = userLogs.length;
    const completed = userLogs.filter(l => l.status === 'completed');
    const playing = userLogs.filter(l => l.status === 'playing');
    const backlog = userLogs.filter(l => l.status === 'backlog');
    const wishlist = userLogs.filter(l => l.status === 'wishlist');
    
    const ratings = userLogs.filter(l => l.rating);
    const sum = ratings.reduce((acc, curr) => {
      const r = typeof curr.rating === 'string' ? parseFloat(curr.rating) : curr.rating;
      return acc + (r || 0);
    }, 0);
    let avgRating = '-';
    if (ratings.length > 0) {
      const avg = sum / ratings.length / 2;
      avgRating = avg % 1 === 0 ? String(avg) : avg.toFixed(1);
    }

    return {
      total,
      completedCount: completed.length,
      playingCount: playing.length,
      backlogCount: backlog.length,
      avgRating,
      completed,
      playing,
      backlog,
      wishlist
    };
  });

  function mapLogsToGames(list: any[]) {
    return list.map(log => {
      const match = resolvedGamesMetadata.find(g => String(g.id) === String(log.game.id));
      return {
        uri: log.id,
        id: log.game.id,
        slug: match?.slug,
        title: log.game.title,
        coverUrl: log.game.coverUrl,
        rating: log.rating,
        releaseYear: match?.releaseYear,
        metaLabel: formatLogDate(log.createdAt),
        summary: match?.summary,
        genres: match?.genres,
        platforms: match?.platforms
      };
    });
  }

  function formatLogDate(value: string | undefined) {
    if (!value) return '';

    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';

    return date.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });
  }

  function getGamesByStatus(status: 'completed' | 'playing' | 'backlog' | 'wishlist') {
    return mapLogsToGames(userLogs.filter(l => l.status === status));
  }

  const completedGames = $derived(getGamesByStatus('completed'));
  const playingGames = $derived(getGamesByStatus('playing'));
  const backlogGames = $derived(getGamesByStatus('backlog'));
  const wishlistGames = $derived(getGamesByStatus('wishlist'));
</script>

<svelte:head>
  <title>{profile?.displayName ? `${profile.displayName} (@${handle})` : `@${handle}`} | skylog</title>
  <meta name="description" content="View the gaming profile, logged games, reviews, and stats for @{handle} on skylog." />
  <meta property="og:title" content={profile?.displayName ? `${profile.displayName} on skylog` : `@${handle} on skylog`} />
  <meta property="og:description" content="Check out the games backlog, playtimes, and gaming stats on skylog." />
  <meta property="og:type" content="website" />
</svelte:head>

{#if isLoadingProfile}
  <Skeletons routeId="/profile/[handle]" />
{:else}
  <div class="min-w-0 space-y-5">
    <ProfileHeader
      {profile}
      {handle}
      {socials}
      {hasAnySocials}
      {isOwnProfile}
      {stats}
      {playtimeStats}
      {copyToClipboard}
      {getSteamLink}
      onEditSocialsClick={openEditSocials}
    />

    <div>
      <!-- Tabs header -->
      <div class="profile-tabs flex w-full min-w-0 gap-1 overflow-x-auto px-1 border-b border-[var(--color-border)]">
        {#each orderedProfileTabs as tab}
          <button
            onclick={() => activeTab = tab.key}
            aria-pressed={activeTab === tab.key}
            class="relative flex flex-none sm:flex-1 items-center justify-center gap-1.5 px-4 py-3 min-h-12 font-sans text-sm transition-colors focus:outline-none cursor-pointer whitespace-nowrap
            {activeTab === tab.key
              ? 'text-[var(--color-text-primary)] font-bold'
              : 'text-[var(--color-text-secondary)] font-medium hover:text-[var(--color-text-primary)]'}"
          >
            {tab.label}
            {#if tab.key === 'completed'}<span class="text-xs text-[var(--color-text-tertiary)] font-normal">({completedGames.length})</span>{/if}
            {#if tab.key === 'playing'}<span class="text-xs text-[var(--color-text-tertiary)] font-normal">({playingGames.length})</span>{/if}
            {#if tab.key === 'backlog'}<span class="text-xs text-[var(--color-text-tertiary)] font-normal">({backlogGames.length})</span>{/if}
            {#if tab.key === 'wishlist'}<span class="text-xs text-[var(--color-text-tertiary)] font-normal">({wishlistGames.length})</span>{/if}
            {#if tab.key === 'timeline'}<span class="text-xs text-[var(--color-text-tertiary)] font-normal">({userLogs.length})</span>{/if}

            {#if activeTab === tab.key}
              <!-- Active indicator -->
              <div class="absolute bottom-0 left-0 right-0 h-[2px] bg-[var(--color-accent)] sm:left-4 sm:right-4 transition-all duration-200"></div>
            {/if}
          </button>
        {/each}
      </div>
    </div>

    {#if ['completed', 'playing', 'backlog', 'wishlist'].includes(activeTab)}
      <div class="flex items-center justify-end px-3 sm:px-0">
        <div class="flex items-center p-1 rounded-lg surface-card">
          <button
            onclick={() => libraryView = 'grid'}
            class="flex items-center gap-1.5 px-3 py-1.5 rounded-md font-sans text-sm font-medium transition-colors cursor-pointer {libraryView === 'grid' ? 'bg-[var(--color-accent)] text-[var(--color-text-inverted)] shadow-sm' : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-base-raised)]'}"
          >
            <span class="material-symbols-outlined text-[16px]">grid_view</span>
            Grid
          </button>
          <button
            onclick={() => libraryView = 'list'}
            class="flex items-center gap-1.5 px-3 py-1.5 rounded-md font-sans text-sm font-medium transition-colors cursor-pointer {libraryView === 'list' ? 'bg-[var(--color-accent)] text-[var(--color-text-inverted)] shadow-sm' : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-base-raised)]'}"
          >
            <span class="material-symbols-outlined text-[16px]">view_list</span>
            List
          </button>
        </div>
      </div>
    {/if}

    <!-- Tab Content -->
    <div class="pt-2">
      {#if activeTab === 'stats'}
        <ProfileStats
          {userLogs}
          {resolvedGamesMetadata}
          {isLoadingStats}
          {stats}
          {isOwnProfile}
          {isEditableLog}
          {openEditLog}
          {handleDeleteLog}
          {pendingDeleteUri}
          {revealedSpoilers}
          {toggleSpoilerReveal}
        />
      {:else if activeTab === 'timeline'}
        <ProfileTimeline
          {userLogs}
          {isEditableLog}
          openEditLogByUri={openEditLogByUri}
          removeTimelineEntry={removeTimelineEntry}
          removeAdminTimelineEntry={removeAdminTimelineEntry}
        />
      {:else}
        <ProfileLibraryView
          activeTab={activeTab as 'completed' | 'playing' | 'backlog' | 'wishlist'}
          {libraryView}
          {resolvedGamesMetadata}
          {completedGames}
          {playingGames}
          {backlogGames}
          {wishlistGames}
          {userLogs}
          {isOwnProfile}
          {pendingDeleteUri}
          {isEditableLog}
          {getLogByUri}
          openEditLogByUri={openEditLogByUri}
          handleDeleteLog={handleDeleteLog}
          removeTimelineEntry={removeTimelineEntry}
          removeAdminTimelineEntry={removeAdminTimelineEntry}
        />
      {/if}
    </div>
  </div>
{/if}

<EditSocialsModal
  bind:isOpen={isEditSocialsOpen}
  socials={socials}
  onClose={() => isEditSocialsOpen = false}
  onSave={handleSaveSocials}
/>

{#if LoggingModal}
  <LoggingModal
    bind:isOpen={isEditLogModalOpen}
    mode="edit"
    game={editModalGame}
    initialData={editInitialData}
    onClose={() => {
      isEditLogModalOpen = false;
      editingLog = null;
    }}
    onSave={saveEditedLog}
  />
{/if}
