<script lang="ts">
  import { auth } from '$lib/atproto/auth.svelte';
  import { untrack } from 'svelte';
  import GameHeader from '$lib/components/games/GameHeader.svelte';
  import GameMedia from '$lib/components/games/GameMedia.svelte';
  import GameFriendActivity from '$lib/components/games/GameFriendActivity.svelte';
  import GameCommunityActivity from '$lib/components/games/GameCommunityActivity.svelte';
  import LoggingModal from '$lib/components/LoggingModal.svelte';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { loginForGame } from '$lib/loginReturn';
  import { toast } from '$lib/toast.svelte';
  import { SKYLOG_COLLECTIONS } from '$lib/atproto/collections';
  import { registerManagedAtprotoRecord, deleteManagedGameLog } from '$lib/atproto/managedRecords';
  import { deleteReviewRecords } from '$lib/atproto/reviewDeletion';
  import { createEmptyHiddenSubjectMap, loadHiddenSubjectMap, type HiddenSubjectMap } from '$lib/moderation/client';
  import { isPrimaryAdminHandle } from '$lib/admin';
  import { applyReadableLogoForeground } from '$lib/logoContrast';
  import { getGroupGameHref } from '$lib/games';
  import { getReviewEntryUrl } from '$lib/siteLinks';
  import { buildBlueskyPostText, buildBlueskyStatsReply } from '$lib/blueskyPostText';
  import { getProxiedIgdbImageUrl } from '$lib/urlSecurity';
  import { createReviewImageBlob, createShareCardBlob } from '$lib/shareCard';

  interface GameLog {
    id: string;
    user: {
      handle: string;
      avatar?: string;
      displayName: string;
    };
    game: {
      id: string;
      title: string;
      coverUrl: string;
    };
    status: 'playing' | 'completed' | 'dropped' | 'backlog' | 'wishlist';
    rating?: number;
    review?: string;
    spoiler?: boolean;
    hoursPlayed?: number;
    platform?: string;
    recommended?: boolean;
    difficulty?: string;
    replayCount?: number;
    wouldReplay?: boolean;
    mood?: string;
    createdAt: string;
  }

  let { data } = $props();
  const gameId = $derived(data.gameId);

  let game = $state<any>(null);
  let isLoadingGame = $state(true);

  function getProxiedUrl(url: string | undefined | null, size = 'cover_big') {
    if (!url) return '';
    if (url.startsWith('data:')) return url;
    if (url.includes('/api/proxy/image')) return url;
    return getProxiedIgdbImageUrl(url, size) || url;
  }

  let gameLogs = $state<GameLog[]>([]);
  let userGameLogs = $state<any[]>([]);
  const existingLogForGame = $derived(userGameLogs[0] || null);
  let friendGameLogs = $state<GameLog[]>([]);
  let revealedSpoilers = $state(new Set<string>());
  let hiddenSubjects = $state<HiddenSubjectMap>(createEmptyHiddenSubjectMap());

  function toggleSpoilerReveal(id: string) {
    if (revealedSpoilers.has(id)) {
      revealedSpoilers.delete(id);
    } else {
      revealedSpoilers.add(id);
    }
    revealedSpoilers = new Set(revealedSpoilers);
  }

  let isLoadingFriendLogs = $state(false);

  let hltbData = $state<any>(null);
  let isLoadingHltb = $state(false);

  let steamReviewData = $state<{ metacritic: any; steam: any } | null>(null);
  let isLoadingSteam = $state(false);
  let lastUserActivityKey = '';
  let lastCommunityLogsKey = '';

  // URI of the log currently showing an inline delete confirmation
  let deletingUri = $state<string | null>(null);
  let pendingAdminDeleteUri = $state<string | null>(null);

  $effect(() => {
    game = data.initialGame ?? null;
    isLoadingGame = !data.initialGame;
    gameLogs = Array.isArray(data.initialGameLogs) ? data.initialGameLogs : [];

    // Resolve streamed HLTB promise in client
    if (data.streamed?.hltb) {
      isLoadingHltb = true;
      data.streamed.hltb.then((payload: any) => {
        if (payload && Array.isArray(payload.results)) {
          const results = payload.results;
          const match =
            results.find(
              (entry: any) =>
                entry?.gameName &&
                String(entry.gameName).toLowerCase().trim() === String(game?.title).toLowerCase().trim()
            ) || results[0];

          hltbData = match
            ? {
                main: match?.mainStory,
                extra: match?.mainExtra,
                completionist: match?.completionist,
                imageUrl: match?.gameImageUrl,
                id: match?.gameId,
                name: match?.gameName
              }
            : null;
        } else {
          hltbData = null;
        }
        isLoadingHltb = false;
      }).catch(() => {
        hltbData = null;
        isLoadingHltb = false;
      });
    } else {
      hltbData = null;
      isLoadingHltb = false;
    }

    // Resolve streamed Steam reviews promise in client
    if (data.streamed?.steam) {
      isLoadingSteam = true;
      data.streamed.steam.then((payload: any) => {
        steamReviewData = payload;
        isLoadingSteam = false;
      }).catch(() => {
        steamReviewData = null;
        isLoadingSteam = false;
      });
    } else {
      steamReviewData = null;
      isLoadingSteam = false;
    }

    if (data.initialGame) {
      saveRecentGame(data.initialGame);
    }
  });

  $effect(() => {
    if (gameId) {
      loadAllGamePageData();
    }
  });

  $effect(() => {
    loadHiddenSubjectMap().then((map) => {
      hiddenSubjects = map;
    });
  });

  $effect(() => {
    const hiddenIds = hiddenSubjects.byId;
    if (hiddenIds.size > 0) {
      const visibleGameLogs = gameLogs.filter((log) => !hiddenIds.has(log.id));
      const visibleUserLogs = userGameLogs.filter((log) => !hiddenIds.has(log.uri || log.id));
      const visibleFriendLogs = friendGameLogs.filter((log) => !hiddenIds.has(log.id));

      if (visibleGameLogs.length !== gameLogs.length) gameLogs = visibleGameLogs;
      if (visibleUserLogs.length !== userGameLogs.length) userGameLogs = visibleUserLogs;
      if (visibleFriendLogs.length !== friendGameLogs.length) friendGameLogs = visibleFriendLogs;
    }
  });

  async function loadAllGamePageData() {
    const hasServerGame =
      !!data.initialGame && String(data.initialGame.id) === String(gameId);

    if (!hasServerGame) {
      isLoadingGame = true;
      try {
        const gameRes = await fetch(`/api/igdb/batch?ids=${gameId}`);

        if (gameRes.ok) {
          const gamesList = await gameRes.json();
          if (gamesList.length > 0) {
            game = gamesList[0];
            saveRecentGame(game);
          }
        }
      } catch (err) {
        console.error("Failed to load game page details:", err);
      } finally {
        isLoadingGame = false;
      }
    }

    if (game?.title) {
      const tasks: Promise<any>[] = [loadGameLogs()];

      // Only perform client-side queries for static external info if we did not stream them from the server
      if (!hasServerGame) {
        tasks.push(loadHltbData());
        if (game.steamAppId) {
          tasks.push(loadSteamData(game.steamAppId));
        }
      }

      if (auth.user?.authenticated) {
        tasks.push(loadFriendGameLogs());
      }

      await Promise.all(tasks);
    }
  }

  async function loadSteamData(appId: string) {
    isLoadingSteam = true;
    try {
      const res = await fetch(`/api/steam?appid=${appId}`);
      if (res.ok) {
        steamReviewData = await res.json();
      }
    } catch (err) {
      console.warn("Failed to load Steam review details:", err);
    } finally {
      isLoadingSteam = false;
    }
  }

  function saveRecentGame(g: any) {
    if (typeof window === 'undefined' || !g) return;
    try {
      const stored = localStorage.getItem('skylog_recent_games');
      let list = stored ? JSON.parse(stored) : [];
      list = list.filter((item: any) => String(item.id) !== String(g.id));
      list.unshift({
        id: g.id,
        title: g.title,
        coverUrl: g.coverUrl,
        releaseYear: g.releaseYear,
        rating: g.rating,
        summary: g.summary,
        genres: g.genres,
        platforms: g.platforms
      });
      list = list.slice(0, 6);
      localStorage.setItem('skylog_recent_games', JSON.stringify(list));
    } catch (e) {
      console.warn("Failed to save recent game:", e);
    }
  }

  async function loadHltbData() {
    if (!game?.title) return;
    const cacheKey = `skylog_hltb_${game.title.toLowerCase().trim()}`;
    const cached = localStorage.getItem(cacheKey);
    if (cached) {
      try {
        hltbData = JSON.parse(cached);
        return;
      } catch (e) {}
    }

    isLoadingHltb = true;
    try {
      const res = await fetch(`/api/hltb?q=${encodeURIComponent(game.title)}`);
      if (res.ok) {
        const data = await res.json();
        const results = data.results || [];
        if (results.length > 0) {
          const match = results.find((r: any) => r.gameName && r.gameName.toLowerCase().trim() === game.title.toLowerCase().trim()) || results[0];
          hltbData = {
            main: match?.mainStory,
            extra: match?.mainExtra,
            completionist: match?.completionist,
            imageUrl: match?.gameImageUrl,
            id: match?.gameId,
            name: match?.gameName
          };
          localStorage.setItem(cacheKey, JSON.stringify(hltbData));
        } else {
          hltbData = null;
        }
      }
    } catch (err) {
      console.error("Failed to load HLTB details:", err);
      hltbData = null;
    } finally {
      isLoadingHltb = false;
    }
  }

  $effect(() => {
    const key = game?.id && auth.user?.authenticated
      ? `${game.id}:${auth.user.did || auth.user.handle}`
      : '';

    if (!key) {
      if (lastUserActivityKey !== '') lastUserActivityKey = '';
      if (userGameLogs.length > 0 || friendGameLogs.length > 0) {
        untrack(() => {
          userGameLogs = [];
          friendGameLogs = [];
        });
      }
      return;
    }

    if (key === lastUserActivityKey) return;
    lastUserActivityKey = key;
    untrack(() => {
      void loadUserHistory();
      void loadFriendGameLogs();
    });
  });

  $effect(() => {
    const key = game?.id ? `${game.id}:${auth.user?.handle || 'public'}` : '';
    if (!key || key === lastCommunityLogsKey) return;

    lastCommunityLogsKey = key;
    untrack(() => {
      void loadGameLogs();
    });
  });

  async function loadFriendGameLogs() {
    await auth.restorePromise;

    if (!game?.id || !auth.user?.authenticated) {
      friendGameLogs = [];
      return;
    }

    if (!auth.hasAuthenticatedSession) {
      friendGameLogs = [];
      return;
    }

    isLoadingFriendLogs = true;
    try {
      const serviceAuthToken = await auth.getServiceAuthToken();
      if (!serviceAuthToken) {
        friendGameLogs = [];
        return;
      }

      const gId = String(game.id);
      const headers: Record<string, string> = {
        'Accept': 'application/json',
        Authorization: `Bearer ${serviceAuthToken}`
      };

      const res = await fetch(`/api/bsky/friends-game-activity?gameId=${encodeURIComponent(gId)}`, {
        headers
      });

      if (!res.ok) {
        throw new Error(`Failed to fetch friend activity: ${res.status}`);
      }

      const data = await res.json();
      friendGameLogs = Array.isArray(data?.logs) ? data.logs : [];
    } catch (err) {
      console.error('Failed to load friend game logs:', err);
      friendGameLogs = [];
    } finally {
      isLoadingFriendLogs = false;
    }
  }

  async function loadUserHistory() {
    await auth.restorePromise;

    if (!game || !auth.user?.authenticated) return;
    if (!auth.hasAuthenticatedSession) {
      userGameLogs = [];
      return;
    }
    try {
      const res = await auth.agent.api.com.atproto.repo.listRecords({
        repo: auth.user.did,
        collection: SKYLOG_COLLECTIONS.gameLog,
        limit: 100
      });
      const records = Array.isArray(res.data.records) ? res.data.records : [];
      userGameLogs = records
        .map((r: any) => ({
          uri: r.uri,
          cid: r.cid,
          ...r.value
        }))
        .filter((r: any) => String(r.gameId) === String(game.id))
        .sort((a: any, b: any) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    } catch (err) {
      console.error('Failed to load user game history:', err);
      userGameLogs = [];
    }
  }

  async function loadGameLogs() {
    if (!game) return;
    try {
      const managedLogsPromise = fetch(
        `/api/skylog/logs?gameId=${encodeURIComponent(String(game.id))}&limit=30`
      );
      const res = { ok: true, status: 200, json: async () => ({ posts: [] }) };
      const managedData = await (await managedLogsPromise).json().catch(() => ({}));
      const managedLogs = Array.isArray(managedData.logs) ? managedData.logs : [];

      if (!res.ok) {
        console.warn('Skylog game logs failed (status):', res.status);
        gameLogs = managedLogs;
        return;
      }

      gameLogs = managedLogs.sort(
        (a: any, b: any) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
      );
      return;

      const data = await res.json();
      const posts: any[] = data.posts || [];
      const postLogs: any[] = posts.map((post: any) => {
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

        let status: 'playing' | 'completed' | 'dropped' | 'backlog' = 'completed';
        const lower = text.toLowerCase();
        if (lower.includes('playing') || lower.includes('started')) {
          status = 'playing';
        } else if (lower.includes('backlog') || lower.includes('wishlist')) {
          status = 'backlog';
        } else if (lower.includes('dropped') || lower.includes('quit')) {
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

        const isSpoiler = !!post.record?.spoiler || lower.includes('#spoiler') || lower.includes('[spoiler]') || lower.includes('contains spoiler') || lower.includes('contains spoilers');
        const platform = text.match(/(?:🎮\s*Platform:|platform:)\s*([^\n]+)/i)?.[1]?.trim();

        return {
          id: post.uri,
          user: {
            handle: post.author.handle,
            avatar: post.author.avatar,
            displayName: post.author.displayName || post.author.handle
          },
          game: {
            id: game.id,
            title: game.title,
            coverUrl: game.coverUrl
          },
          status,
          rating,
          review: text,
          spoiler: isSpoiler,
          hoursPlayed,
          platform,
          recommended,
          difficulty,
          replayCount,
          wouldReplay,
          mood,
          createdAt: post.record.createdAt
        };
      });
      const combined = [...managedLogs];
      for (const feedLog of postLogs) {
        const customMatch = combined.find(
          (customLog) =>
            String(customLog.user?.handle || '').toLowerCase() === String(feedLog.user?.handle || '').toLowerCase() &&
            customLog.status === feedLog.status
        );

        if (customMatch) {
          customMatch.postUri = feedLog.postUri || customMatch.postUri;
          customMatch.likeCount = feedLog.likeCount || customMatch.likeCount || 0;
          customMatch.repostCount = feedLog.repostCount || customMatch.repostCount || 0;
          customMatch.viewerLike = feedLog.viewerLike || customMatch.viewerLike;
          customMatch.viewerRepost = feedLog.viewerRepost || customMatch.viewerRepost;
        } else {
          combined.push(feedLog);
        }
      }
      gameLogs = combined.sort(
        (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
      );
    } catch (e) {
      console.error('Failed to load Skylog game logs:', e);
      gameLogs = [];
    }
  }

  const communityLogs = $derived.by(() => {
    const handle = auth.user?.handle?.toLowerCase();
    return handle
      ? gameLogs.filter(l => (l.user?.handle || '').toLowerCase() !== handle)
      : gameLogs;
  });

  const stats = $derived.by(() => {
    if (communityLogs.length === 0) return { avgRating: '-', count: 0 };
    const ratings = communityLogs.filter(l => l.rating);
    const sum = ratings.reduce((acc, curr) => acc + (curr.rating || 0), 0);
    let avgRating = '-';
    if (ratings.length > 0) {
      const avg = sum / ratings.length / 2;
      avgRating = avg % 1 === 0 ? String(avg) : avg.toFixed(1);
    }
    return {
      avgRating,
      count: communityLogs.length
    };
  });

  const posterGallery = $derived.by(() => {
    if (!game) return [];

    const posters = [
      {
        id: String(game.id),
        title: game.title,
        imageUrl: game.coverUrl,
        label: 'Cover Art'
      },
      ...((game.artworkUrls || []).map((url: string, index: number) => ({
        id: `${game.id}-artwork-${index}`,
        title: `${game.title} (Artwork ${index + 1})`,
        imageUrl: url,
        label: 'Official Artwork'
      })))
    ]
      .filter((entry) => entry.imageUrl)
      .filter((entry, index, arr) => arr.findIndex((candidate) => candidate.imageUrl === entry.imageUrl) === index);

    return posters;
  });

  let isModalOpen = $state(false);
  let resumedGameId = '';

  $effect(() => {
    if (page.url.searchParams.get('log') === '1' && game?.id && auth.user?.authenticated && !auth.isRestoring) {
      const id = String(game.id);
      untrack(() => {
        if (resumedGameId === id) return;
        resumedGameId = id;
        isModalOpen = true;
      });
    }
  });

  async function openLoggingModal() {
    await auth.restorePromise;

    if (!auth.user?.authenticated) {
      goto(loginForGame(page.url.pathname));
      return;
    }

    isModalOpen = true;
  }

  function createHorizontalCardBlob(imageUrl: string): Promise<Blob> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const width = 1200;
        const height = 630;
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Could not get 2d context'));
          return;
        }

        const imgAspect = img.width / img.height;
        const canvasAspect = width / height;
        let bgW = width;
        let bgH = height;
        let bgX = 0;
        let bgY = 0;

        if (imgAspect > canvasAspect) {
          bgW = height * imgAspect;
          bgX = (width - bgW) / 2;
        } else {
          bgH = width / imgAspect;
          bgY = (height - bgH) / 2;
        }

        try {
          ctx.filter = 'blur(40px)';
        } catch (e) {}
        
        ctx.drawImage(img, bgX, bgY, bgW, bgH);
        
        try {
          ctx.filter = 'none';
        } catch (e) {}

        ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
        ctx.fillRect(0, 0, width, height);

        const padY = 50;
        const targetH = height - (padY * 2);
        const targetW = targetH * imgAspect;
        const targetX = (width - targetW) / 2;
        const targetY = padY;

        ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
        ctx.shadowBlur = 30;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 10;

        ctx.fillStyle = '#0A0A0A';
        ctx.fillRect(targetX, targetY, targetW, targetH);

        ctx.shadowColor = 'transparent';
        ctx.shadowBlur = 0;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 0;

        ctx.drawImage(img, targetX, targetY, targetW, targetH);

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
        ctx.lineWidth = 2;
        ctx.strokeRect(targetX, targetY, targetW, targetH);

        canvas.toBlob((blob) => {
          if (blob) {
            resolve(blob);
          } else {
            reject(new Error('Failed to convert canvas to blob'));
          }
        }, 'image/jpeg', 0.85);
      };
      img.onerror = (err) => {
        reject(err);
      };
      img.src = imageUrl;
    });
  }

  async function saveGameLog(logData: {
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
    if (!game || !auth.user) return;
    await auth.restorePromise;
    if (!(await auth.ensureWritableSession())) {
      isModalOpen = false;
      toast.show('Please sign in again before saving logs.', 'error');
      goto('/login');
      return;
    }
    const userDid = auth.user.did;

    isModalOpen = false;

    // Snapshot state for potential rollback
    const previousUserLogs = [...userGameLogs];
    const previousGameLogs = [...gameLogs];

    const existingLog = existingLogForGame;
    const tempUri = existingLog ? existingLog.uri : `at://${userDid}/${SKYLOG_COLLECTIONS.gameLog}/temp_${Date.now()}`;
    const normalizedHoursPlayed = logData.status === 'wishlist' ? undefined : logData.hoursPlayed || undefined;

    // Construct the optimistic local history log
    const tempLog = {
      uri: tempUri,
      cid: existingLog ? existingLog.cid : 'temp_cid',
      gameId: game.id,
      gameTitle: game.title,
      gamePoster: game.coverUrl,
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
      hoursPlayed: normalizedHoursPlayed,
      platform: logData.platform || undefined,
      createdAt: existingLog ? existingLog.createdAt : new Date().toISOString()
    };

    // Construct the optimistic community/general activity log
    const tempGameLog: GameLog = {
      id: tempUri,
      user: {
        handle: auth.user.handle,
        avatar: auth.user.avatar,
        displayName: auth.user.displayName || auth.user.handle
      },
      game: {
        id: game.id,
        title: game.title,
        coverUrl: game.coverUrl
      },
      status: logData.status,
      rating: logData.rating > 0 ? logData.rating : undefined,
      review: logData.review || undefined,
      spoiler: logData.spoiler || undefined,
      hoursPlayed: normalizedHoursPlayed,
      platform: logData.platform || undefined,
      recommended: logData.recommended ?? undefined,
      difficulty: logData.difficulty || undefined,
      replayCount: logData.replayCount || undefined,
      wouldReplay: logData.wouldReplay ?? undefined,
      mood: logData.mood || undefined,
      createdAt: tempLog.createdAt
    };

    // Optimistically update lists instantly
    if (existingLog) {
      userGameLogs = userGameLogs.map(log => (log.uri === existingLog.uri) ? tempLog : log);
      gameLogs = gameLogs.map(log => (log.id === existingLog.uri) ? tempGameLog : log);
    } else {
      userGameLogs = [tempLog, ...userGameLogs];
      gameLogs = [tempGameLog, ...gameLogs];
    }

    let statsReplyFailed = false;
    try {
      if (auth.canWriteRepo) {
        const agent = auth.agent;
        let createdPostUri = existingLog ? existingLog.blueskyPostUri : '';
        let createdPostCid = existingLog ? existingLog.blueskyPostCid : '';
        let createdReplyUri = existingLog?.blueskyReplyUri || '';
        let createdReplyCid = existingLog?.blueskyReplyCid || '';
        let record = {
          $type: SKYLOG_COLLECTIONS.gameLog,
          gameId: game.id,
          gameTitle: game.title,
          gamePoster: game.coverUrl,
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
          hoursPlayed: normalizedHoursPlayed,
          platform: logData.platform || undefined,
          createdAt: tempLog.createdAt,
          blueskyPostUri: createdPostUri || undefined,
          blueskyPostCid: createdPostCid || undefined,
          blueskyReplyUri: createdReplyUri || undefined,
          blueskyReplyCid: createdReplyCid || undefined
        };

        let savedUri = '';
        let savedCid = '';

        if (existingLog) {
          const rkey = existingLog.uri.split('/').pop()!;
          if (logData.shareToBluesky && existingLog.blueskyPostUri) {
            await deleteReviewRecords(agent, userDid, existingLog.uri, existingLog, { deleteSource: false });
            createdPostUri = '';
            createdPostCid = '';
            createdReplyUri = '';
            createdReplyCid = '';
            record.blueskyPostUri = undefined;
            record.blueskyPostCid = undefined;
            record.blueskyReplyUri = undefined;
            record.blueskyReplyCid = undefined;
          }

          const putRes = await agent.api.com.atproto.repo.putRecord({
            repo: userDid,
            collection: SKYLOG_COLLECTIONS.gameLog,
            rkey,
            record
          });
          savedUri = existingLog.uri;
          savedCid = putRes.data.cid;
        } else {
          const createRes = await agent.api.com.atproto.repo.createRecord({
            repo: userDid,
            collection: SKYLOG_COLLECTIONS.gameLog,
            record
          });
          savedUri = createRes.data.uri;
          savedCid = createRes.data.cid;
        }

        await registerManagedAtprotoRecord({
          uri: savedUri,
          cid: savedCid,
          subjectType: 'game_log',
          recordValue: record,
          createdAt: record.createdAt
        });

        if (logData.shareToBluesky) {
          const reviewUrl = getReviewEntryUrl({
            handle: auth.user.handle,
            recordUri: savedUri,
            currentOrigin: window.location.origin
          });
          const postText = buildBlueskyPostText({
            status: logData.status,
            gameTitle: game.title,
            rating: logData.rating,
            review: logData.review,
            hoursPlayed: normalizedHoursPlayed,
            platform: logData.platform,
            recommended: logData.recommended,
            difficulty: logData.difficulty,
            replayCount: logData.replayCount,
            wouldReplay: logData.wouldReplay,
            mood: logData.mood,
            gameUrl: reviewUrl
          });
          
          const statsReply = buildBlueskyStatsReply({
            ...logData,
            gameTitle: game.title,
            hoursPlayed: normalizedHoursPlayed,
            gameUrl: reviewUrl
          });
          // The link exists even when the cover is missing or cannot be uploaded.
          let linkCardEmbed: any = statsReply.embed;
          if (game.coverUrl) {
            try {
              const proxiedUrl = `${window.location.origin}/api/proxy/image?url=${encodeURIComponent(game.coverUrl)}`;
              
              let finalBlob: Blob;
              try {
                finalBlob = await createHorizontalCardBlob(proxiedUrl);
              } catch (canvasErr) {
                console.warn('Canvas compositor failed, falling back to raw fetch:', canvasErr);
                const imgRes = await fetch(proxiedUrl);
                finalBlob = await imgRes.blob();
              }
              
              const uploadRes = await agent.uploadBlob(finalBlob, { encoding: finalBlob.type });

              linkCardEmbed.external.thumb = uploadRes.data.blob;
            } catch (err) {
              console.warn('Failed to upload thumbnail to Bluesky:', err);
            }
          }

          let shareCardEmbed: any = undefined;
          try {
            const highResCoverUrl = game.coverUrl ? game.coverUrl.replace(/t_[^/]+/, 't_original') : undefined;
            const proxiedUrl = highResCoverUrl
              ? `${window.location.origin}/api/proxy/image?url=${encodeURIComponent(highResCoverUrl)}`
              : undefined;

            const shareCardBlob = await createShareCardBlob({
              coverUrl: proxiedUrl,
              gameTitle: game.title,
              status: logData.status,
              rating: logData.rating,
              review: logData.review,
              platform: logData.platform,
              hoursPlayed: normalizedHoursPlayed,
              authorHandle: auth.user.handle,
              dateLabel: new Date(record.createdAt).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' }),
              subtitle: [logData.platform, logData.difficulty].filter(Boolean).join(' / '),
              recommended: logData.recommended,
              difficulty: logData.difficulty,
              startDateLabel: logData.startDate,
              mood: logData.mood
            });
            const shareCardUpload = await agent.uploadBlob(shareCardBlob, { encoding: shareCardBlob.type });
            
            shareCardEmbed = {
              $type: 'app.bsky.embed.images',
              images: [
                {
                  alt: `${game.title} review`,
                  image: shareCardUpload.data.blob,
                  aspectRatio: {
                    width: 1200,
                    height: 630
                  }
                }
              ]
            };
          } catch (err) {
            console.warn('Failed to build Bluesky share assets:', err);
          }

          const { RichText } = await import('@atproto/api');
          const rt = new RichText({ text: postText });
          await rt.detectFacets(agent);

          const postRes = await agent.post({
            text: rt.text,
            facets: rt.facets,
            embed: shareCardEmbed,
            createdAt: new Date().toISOString()
          });
          createdPostUri = postRes.uri;
          createdPostCid = postRes.cid;
          // Save the parent reference before posting its reply so a later failure
          // cannot leave a share that Skylog does not know how to delete.
          record = { ...record, blueskyPostUri: createdPostUri, blueskyPostCid: createdPostCid };
          const linkedLog = await agent.api.com.atproto.repo.putRecord({
            repo: userDid, collection: SKYLOG_COLLECTIONS.gameLog,
            rkey: savedUri.split('/').pop()!, record
          });
          savedCid = linkedLog.data.cid;
          await registerManagedAtprotoRecord({
            uri: savedUri, cid: savedCid, subjectType: 'game_log',
            recordValue: record, createdAt: record.createdAt
          });
          await registerManagedAtprotoRecord({
            uri: postRes.uri,
            cid: postRes.cid,
            subjectType: 'bluesky_post',
            recordValue: {
              text: rt.text,
              facets: rt.facets,
              embed: shareCardEmbed,
              createdAt: new Date().toISOString()
            }
          });

          try {
            const replyRecord = {
              ...statsReply,
              reply: {
                root: { uri: postRes.uri, cid: postRes.cid },
                parent: { uri: postRes.uri, cid: postRes.cid }
              },
              embed: linkCardEmbed,
              createdAt: new Date().toISOString()
            };
            const replyRes = await agent.post(replyRecord);
            createdReplyUri = replyRes.uri;
            createdReplyCid = replyRes.cid;
            await registerManagedAtprotoRecord({
              uri: replyRes.uri, cid: replyRes.cid, subjectType: 'bluesky_post',
              recordValue: replyRecord, createdAt: replyRecord.createdAt
            });
          } catch (replyErr) {
            statsReplyFailed = true;
            console.warn('Failed to post stats reply thread:', replyErr);
          }
        }

        if (createdPostUri && createdPostCid) {
          record = {
            ...record,
            blueskyPostUri: createdPostUri,
            blueskyPostCid: createdPostCid,
            blueskyReplyUri: createdReplyUri || undefined,
            blueskyReplyCid: createdReplyCid || undefined
          };
          const updateRes = await agent.api.com.atproto.repo.putRecord({
            repo: auth.user.did,
            collection: SKYLOG_COLLECTIONS.gameLog,
            rkey: savedUri.split('/').pop() || '',
            record
          });
          savedCid = updateRes.data.cid;
          await registerManagedAtprotoRecord({
            uri: savedUri,
            cid: updateRes.data.cid,
            subjectType: 'game_log',
            recordValue: record,
            createdAt: record.createdAt
          });
        }

        // Swap the temporary URI/CID with the real values
        if (!existingLog) {
          userGameLogs = userGameLogs.map(log => 
            log.uri === tempUri ? { ...log, uri: savedUri, cid: savedCid, blueskyPostUri: createdPostUri || undefined, blueskyPostCid: createdPostCid || undefined, blueskyReplyUri: createdReplyUri || undefined, blueskyReplyCid: createdReplyCid || undefined } : log
          );
          gameLogs = gameLogs.map(log => 
            log.id === tempUri ? { ...log, id: savedUri } : log
          );
        } else {
          userGameLogs = userGameLogs.map(log => 
            log.uri === savedUri ? { ...log, cid: savedCid, blueskyPostUri: createdPostUri || undefined, blueskyPostCid: createdPostCid || undefined, blueskyReplyUri: createdReplyUri || undefined, blueskyReplyCid: createdReplyCid || undefined } : log
          );
        }
      }

      // Re-fetch in background to ensure we are perfectly in sync
      loadUserHistory().catch(err => console.warn('Background sync failed:', err));
      if (statsReplyFailed) {
        toast.show('Review saved and shared, but Bluesky could not publish the stats reply.', 'error');
      } else {
        toast.show(`Logged "${game.title}" successfully!`, 'success');
      }
    } catch (e: any) {
      // Revert optimistic updates on error
      userGameLogs = previousUserLogs;
      gameLogs = previousGameLogs;
      toast.show(`Failed to save log: ${e.message}`, 'error');
    }
  }

  async function deleteGameLog(uri: string) {
    if (!auth.user || !auth.user.authenticated) return;
    if (deletingUri !== uri) {
      deletingUri = uri;
      return;
    }
    deletingUri = null;

    const userDid = auth.user.did;

    // Snapshot state for potential rollback
    const previousUserLogs = [...userGameLogs];
    const previousGameLogs = [...gameLogs];

    // Optimistically update lists instantly
    userGameLogs = userGameLogs.filter(log => log.uri !== uri && log.id !== uri);
    gameLogs = gameLogs.filter(log => log.id !== uri);

    try {
      const logToDelete = previousUserLogs.find((log) => log.id === uri || log.uri === uri);
      await deleteManagedGameLog(uri, logToDelete || {});

      toast.show('Log deleted.', 'success');
    } catch (e: any) {
      // Revert optimistic updates on error
      userGameLogs = previousUserLogs;
      gameLogs = previousGameLogs;
      toast.show(`Failed to delete log: ${e.message}`, 'error');
    }
  }

  function getRecordUri(value: { uri?: string; id?: string }) {
    const uri = value?.uri || value?.id;
    return typeof uri === 'string' && uri.startsWith('at://') ? uri : null;
  }

  async function adminDeleteVisibleRecord(uri: string, note = 'Deleted inline from game page') {
    if (!isPrimaryAdminHandle(auth.user?.handle)) return;

    pendingAdminDeleteUri = uri;
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json'
      };
      if (auth.accessToken) {
        headers.Authorization = `Bearer ${auth.accessToken}`;
      }

      const res = await fetch('/api/admin/records', {
        method: 'POST',
        headers,
        body: JSON.stringify({ uri, note })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Failed to moderate record');
      }

      userGameLogs = userGameLogs.filter((log) => getRecordUri(log) !== uri);
      friendGameLogs = friendGameLogs.filter((log) => getRecordUri(log) !== uri);
      gameLogs = gameLogs.filter((log) => getRecordUri(log) !== uri);

      toast.show(
        data.deletionPath === 'REMOTE_RECORD_DELETION'
          ? 'Record deleted.'
          : 'Record suppressed in skylog.',
        'success'
      );
    } catch (err: any) {
      toast.show(err?.message || 'Failed to moderate record', 'error');
    } finally {
      pendingAdminDeleteUri = null;
    }
  }

  function getCompanyPageHref(
    companyName: string,
    role: string = 'company',
    logoUrl?: string
  ) {
    const params = new URLSearchParams();
    if (role !== 'company') params.set('role', role);
    if (logoUrl) params.set('logo', logoUrl);
    const query = params.toString();
    return `/companies/${encodeURIComponent(companyName)}${query ? `?${query}` : ''}`;
  }

  function handleLogoError(e: Event) {
    const img = e.currentTarget as HTMLImageElement;
    img.classList.remove('logo-inverted');

    if (img.src.includes('t_logo_med')) {
      img.src = img.src.replace('t_logo_med', 't_thumb');
    } else {
      img.style.display = 'none';
    }
  }

  function handleCompanyLogoLoad(e: Event) {
    applyReadableLogoForeground(e.currentTarget as HTMLImageElement);
  }
</script>

<svelte:head>
  <title>{game ? `${game.title} - skylog` : 'Game Details - skylog'}</title>
  <meta name="description" content={game ? `Read community reviews, playtimes, and stats for ${game.title} on skylog.` : 'View game details on skylog.'} />
  <meta property="og:title" content={game ? `${game.title} on skylog` : 'Game Details'} />
  <meta property="og:description" content={game?.summary ? game.summary.slice(0, 150) + '...' : 'Check out community stats, hours played, and reviews on skylog.'} />
  <meta property="og:type" content="website" />
</svelte:head>

{#if isLoadingGame}
  <div class="space-y-10 animate-pulse pt-6 lg:pt-8">
    <!-- Skeleton Hero Banner -->
    <div class="bg-zinc-900 border border-white/10 relative flex min-h-0 items-start overflow-hidden rounded-lg p-4 sm:p-5 md:min-h-[30vh] md:items-end md:p-8">
      <div class="relative z-10 flex w-full flex-col gap-4 md:flex-row md:items-end md:gap-6">
        <div class="hidden w-28 flex-shrink-0 rounded-lg aspect-[2/3] bg-zinc-800 sm:block md:w-32"></div>
        <div class="flex min-w-0 flex-grow flex-col gap-4 md:flex-row md:items-end md:justify-between md:gap-6">
          <div class="min-w-0 flex-grow space-y-3">
            <div class="flex items-start gap-3">
              <div class="w-20 flex-shrink-0 rounded-lg aspect-[2/3] bg-zinc-800 sm:hidden"></div>
              <div class="min-w-0 flex-1 space-y-2">
                <div class="h-6 w-44 rounded bg-zinc-800 sm:w-64 md:h-8"></div>
                <div class="h-3 w-16 rounded bg-zinc-800"></div>
              </div>
            </div>
            <div class="flex flex-wrap gap-2">
              {#each Array(5) as _}
                <div class="h-6 w-20 rounded-lg bg-zinc-800"></div>
              {/each}
            </div>
            <div class="flex flex-wrap gap-2">
              {#each Array(4) as _}
                <div class="h-6 w-24 rounded-lg bg-zinc-800"></div>
              {/each}
            </div>
          </div>
          <div class="grid w-full grid-cols-2 gap-2 md:block md:w-48 md:space-y-3">
            <div class="h-10 rounded-lg bg-zinc-800"></div>
            <div class="h-10 rounded-lg bg-zinc-800"></div>
          </div>
        </div>
      </div>
    </div>

    <!-- Skeleton Grid -->
    <div class="grid grid-cols-1 lg:grid-cols-3 gap-8">
      <div class="lg:col-span-2 space-y-6">
        <div class="h-6 w-32 bg-zinc-800 rounded border-b border-white/10"></div>
        <div class="space-y-2">
          <div class="h-3 w-full bg-zinc-800 rounded"></div>
          <div class="h-3 w-full bg-zinc-800 rounded"></div>
          <div class="h-3 w-2/3 bg-zinc-800 rounded"></div>
        </div>
        <div class="hidden space-y-4 lg:block">
          <div class="h-5 w-40 bg-zinc-800 rounded"></div>
          <div class="flex gap-4 overflow-hidden">
            {#each Array(3) as _}
              <div class="h-36 w-64 shrink-0 bg-zinc-800 rounded-lg"></div>
            {/each}
          </div>
        </div>
      </div>
      <div class="space-y-8">
        <div class="space-y-4">
          <div class="h-6 w-32 bg-zinc-800 rounded"></div>
          <div class="bg-zinc-900 border border-white/10 rounded-lg p-5">
            <div class="grid grid-cols-3 gap-2">
              {#each Array(3) as _}
                <div class="h-16 bg-zinc-800 rounded-lg"></div>
              {/each}
            </div>
          </div>
        </div>
        <div class="space-y-3">
          <div class="h-6 w-36 bg-zinc-800 rounded"></div>
          <div class="h-24 bg-zinc-900 border border-white/10 rounded-lg"></div>
        </div>
      </div>
      <div class="space-y-4 lg:hidden">
        <div class="h-5 w-40 bg-zinc-800 rounded"></div>
        <div class="flex gap-4 overflow-hidden">
          {#each Array(2) as _}
            <div class="h-28 w-[min(78vw,18rem)] shrink-0 bg-zinc-800 rounded-lg"></div>
          {/each}
        </div>
      </div>
    </div>
  </div>
{:else if game}
  <div class="space-y-10 pt-6 lg:pt-8">
    <GameHeader
      {game}
      {stats}
      {steamReviewData}
      {getProxiedUrl}
      {getCompanyPageHref}
      {handleCompanyLogoLoad}
      {handleLogoError}
      chatHref={getGroupGameHref(game)}
      onLogClick={openLoggingModal}
      onChatClick={() => {
        try {
          if (typeof sessionStorage !== 'undefined') {
            sessionStorage.setItem('skylog_pending_group_game', JSON.stringify(game));
          }
        } catch (err) {
          console.warn('Failed to cache game before opening group chat:', err);
        }
      }}
    />

    <!-- About & Summary -->
    <div class="grid grid-cols-1 lg:grid-cols-3 gap-8">
      <div class="lg:col-span-2 space-y-6">
        <h2 class="font-sans font-bold text-[18px] text-white tracking-tight uppercase border-b border-white/10 pb-2">Summary</h2>
        <p class="font-sans text-[14px] text-zinc-400 leading-relaxed max-w-3xl text-left">{game.summary}</p>

        <div class="hidden lg:block">
          <GameMedia
            {game}
            {posterGallery}
            {getProxiedUrl}
          />
        </div>
      </div>

      <!-- Sidebar: User history and Recent activity -->
      <div class="flex flex-col gap-8 text-left">
        <!-- HowLongToBeat Estimates Card -->
        <div class="order-2 space-y-4">
          <h2 class="font-sans font-bold text-[18px] text-white tracking-tight uppercase flex items-center gap-2 border-b border-white/10 pb-2">
            <span class="material-symbols-outlined text-zinc-100 text-[20px]">schedule</span>
            Time To Beat
          </h2>

          {#if isLoadingHltb}
            <div class="bg-zinc-900 border border-white/10 rounded-lg p-5 animate-pulse space-y-3">
              <div class="h-4 bg-zinc-800 rounded-lg w-3/4"></div>
              <div class="h-4 bg-zinc-800 rounded-lg w-1/2"></div>
              <div class="h-4 bg-zinc-800 rounded-lg w-2/3"></div>
            </div>
          {:else if hltbData}
            <div class="bg-zinc-900 border border-white/10 rounded-lg p-5 space-y-4">
              <div class="grid grid-cols-3 gap-2 text-center">
                <div class="bg-zinc-900 border border-white/10 p-3 rounded-lg">
                  <div class="font-sans text-[16px] font-bold text-white">{hltbData.main || '-'}h</div>
                  <div class="font-mono text-[8px] uppercase tracking-wider text-zinc-400 mt-1">Main</div>
                </div>
                <div class="bg-zinc-900 border border-white/10 p-3 rounded-lg">
                  <div class="font-sans text-[16px] font-bold text-zinc-100">{hltbData.extra || '-'}h</div>
                  <div class="font-mono text-[8px] uppercase tracking-wider text-zinc-400 mt-1">Extra</div>
                </div>
                <div class="bg-zinc-900 border border-white/10 p-3 rounded-lg">
                  <div class="font-sans text-[16px] font-bold text-orange-400">{hltbData.completionist || '-'}h</div>
                  <div class="font-mono text-[8px] uppercase tracking-wider text-zinc-400 mt-1">100%</div>
                </div>
              </div>
              <div class="theme-text-muted text-[10px] font-mono">
                Source: HowLongToBeat
              </div>
            </div>
          {:else}
            <div class="bg-zinc-900 border border-white/10 theme-text-muted rounded-lg p-4 text-center font-sans text-[12px]">
              No playtime estimates found for this title.
            </div>
          {/if}
        </div>

        <!-- User Status History Timeline -->
        {#if auth.user && userGameLogs.length > 0}
          <div class="order-1 space-y-4">
            <h2 class="font-sans font-bold text-[18px] text-white tracking-tight uppercase flex items-center gap-2 border-b border-white/10 pb-2">
              <span class="material-symbols-outlined text-zinc-100 text-[20px]">history</span>
              Your History
            </h2>
            
            <div class="relative border-l border-white/10 ml-3.5 pl-5 space-y-6 py-2">
              {#each userGameLogs as hist (hist.uri)}
                <div class="relative">
                  <!-- Dot marker -->
                  <span class="absolute -left-[26px] top-1.5 w-3.5 h-3.5 rounded-full border-2 bg-[#131313] transition-all duration-300
                    {hist.status === 'completed' ? 'border-white/15 shadow-[0_0_8px_rgba(174,240,220,0.5)]' : ''}
                    {hist.status === 'playing' ? 'border-orange-400' : ''}
                    {hist.status === 'dropped' ? 'border-rose-400' : ''}
                    {hist.status === 'backlog' ? 'border-amber-400' : ''}">
                  </span>
                  
                  <!-- Log detail -->
                  <div class="flex flex-col gap-1">
                    <div class="flex items-center justify-between">
                      <span class="text-[12px] font-semibold uppercase tracking-wide text-white flex items-center gap-1.5">
                        <span class="font-bold">{hist.status}</span>
                        {#if hist.rating}
                          <span class="text-amber-400 font-semibold">★ {hist.rating / 2}</span>
                        {/if}
                      </span>
                      {#if deletingUri === hist.uri}
                        <span class="flex items-center gap-1">
                          <span class="font-mono text-[9px] text-rose-400 uppercase tracking-wider">Confirm?</span>
                          <button
                            onclick={() => deleteGameLog(hist.uri)}
                            class="text-rose-400 hover:text-white text-[11px] font-semibold uppercase tracking-wide cursor-pointer focus:outline-none"
                          >Yes</button>
                          <span class="text-zinc-600">|</span>
                          <button
                            onclick={() => deletingUri = null}
                            class="text-zinc-400 hover:text-white text-[11px] font-semibold uppercase tracking-wide cursor-pointer focus:outline-none"
                          >No</button>
                        </span>
                      {:else}
                        <button
                          onclick={() => deleteGameLog(hist.uri)}
                          class="text-rose-500 hover:text-rose-400 text-[11px] font-semibold uppercase tracking-wide cursor-pointer focus:outline-none flex items-center gap-0.5"
                          aria-label="Delete log"
                        >
                          <span class="material-symbols-outlined text-[12px]">delete</span>
                          Delete
                        </button>
                      {/if}
                    </div>
                    <span class="font-sans text-[11px] text-zinc-400/50">
                      {new Date(hist.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                    </span>
                    {#if hist.hoursPlayed}
                      <span class="font-sans text-[11px] flex items-center gap-1.5" style="color: var(--color-text-secondary);">
                        <span class="material-symbols-outlined text-[14px]" style="color: #f59e0b; font-variation-settings: 'wght' 300;">schedule</span>
                        Played {hist.hoursPlayed}h
                      </span>
                    {/if}
                    {#if hist.platform}
                      <span class="font-sans text-[11px] flex items-center gap-1.5" style="color: var(--color-text-secondary);">
                        <span class="material-symbols-outlined text-[14px]" style="color: #3b82f6; font-variation-settings: 'wght' 300;">sports_esports</span>
                        {hist.platform}
                      </span>
                    {/if}
                    {#if hist.recommended !== undefined && hist.recommended !== null}
                      <span class="font-sans text-[11px] flex items-center gap-1.5" style="color: var(--color-text-secondary);">
                        <span class="material-symbols-outlined text-[14px]" style="color: {hist.recommended ? '#10b981' : '#ef4444'}; font-variation-settings: 'wght' 300;">
                          {hist.recommended ? 'thumb_up' : 'thumb_down'}
                        </span>
                        {hist.recommended ? 'Recommended' : 'Not Recommended'}
                      </span>
                    {/if}
                    {#if hist.difficulty}
                      <span class="font-sans text-[11px] flex items-center gap-1.5" style="color: var(--color-text-secondary);">
                        <span class="material-symbols-outlined text-[14px]" style="color: #f59e0b; font-variation-settings: 'wght' 300;">speed</span>
                        {hist.difficulty}
                      </span>
                    {/if}
                    {#if hist.replayCount && hist.replayCount > 0}
                      <span class="font-sans text-[11px] flex items-center gap-1.5" style="color: var(--color-text-secondary);">
                        <span class="material-symbols-outlined text-[14px]" style="color: #10b981; font-variation-settings: 'wght' 300;">replay</span>
                        {hist.replayCount}x Replays
                      </span>
                    {/if}
                    {#if hist.wouldReplay !== undefined && hist.wouldReplay !== null}
                      <span class="font-sans text-[11px] flex items-center gap-1.5" style="color: var(--color-text-secondary);">
                        <span class="material-symbols-outlined text-[14px]" style="color: #8b5cf6; font-variation-settings: 'wght' 300;">repeat</span>
                        {hist.wouldReplay ? 'Would Replay' : 'Would Not Replay'}
                      </span>
                    {/if}
                    {#if hist.completionDate}
                      <span class="font-mono text-[9px] text-zinc-100/70">
                        Completed: {new Date(hist.completionDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                      </span>
                    {/if}
                    {#if hist.review}
                      {#if hist.spoiler}
                        <div class="mt-1">
                          {#if revealedSpoilers.has(hist.uri || hist.id)}
                            <p class="font-sans text-[12px] text-zinc-400 italic leading-relaxed">
                              "{hist.review}"
                            </p>
                            <button
                              onclick={() => toggleSpoilerReveal(hist.uri || hist.id)}
                              class="text-[11px] font-semibold uppercase tracking-wide text-zinc-100 hover:text-white mt-1 cursor-pointer"
                            >
                              Hide Spoiler
                            </button>
                          {:else}
                            <div class="bg-black/40 border border-white/10 rounded-lg p-3 flex flex-col items-start gap-2 max-w-xl">
                              <span class="font-mono text-[9px] text-zinc-100 uppercase tracking-widest flex items-center gap-1">
                                <span class="material-symbols-outlined text-[13px]">warning</span>
                                Review contains spoilers
                              </span>
                              <button
                                onclick={() => toggleSpoilerReveal(hist.uri || hist.id)}
                                class="bg-[#262626] hover:bg-[#323232] text-white px-3 py-1 text-[12px] font-semibold uppercase tracking-wide rounded-lg transition-colors cursor-pointer"
                              >
                                Show Review
                              </button>
                            </div>
                          {/if}
                        </div>
                      {:else}
                        <p class="font-sans text-[12px] text-zinc-400 italic leading-relaxed mt-1">
                          "{hist.review}"
                        </p>
                      {/if}
                    {/if}
                  </div>
                </div>
              {/each}
            </div>
          </div>
        {/if}

        <div class="order-3">
          <GameFriendActivity
            {friendGameLogs}
            {isLoadingFriendLogs}
            {getProxiedUrl}
            {revealedSpoilers}
            {toggleSpoilerReveal}
            {pendingAdminDeleteUri}
            {adminDeleteVisibleRecord}
          />
        </div>

        <div class="order-4">
          <GameCommunityActivity
            {communityLogs}
            {getProxiedUrl}
            {revealedSpoilers}
            {toggleSpoilerReveal}
            {pendingAdminDeleteUri}
            {adminDeleteVisibleRecord}
          />
        </div>
      </div>

      <div class="lg:hidden">
        <GameMedia
          {game}
          {posterGallery}
          {getProxiedUrl}
        />
      </div>
    </div>
  </div>

  <LoggingModal
    bind:isOpen={isModalOpen}
    game={game}
    mode={existingLogForGame ? 'edit' : 'create'}
    initialData={existingLogForGame}
    onClose={() => isModalOpen = false}
    onSave={saveGameLog}
  />
{:else}
  <div class="bg-zinc-900 rounded-lg p-12 text-center border border-white/10 space-y-4">
    <span class="material-symbols-outlined text-[32px] text-zinc-600">error</span>
    <div class="space-y-1">
      <h3 class="font-sans font-bold text-white text-[16px] uppercase tracking-tight">Game not found</h3>
      <p class="font-sans text-[13px] text-zinc-400">The requested game ID could not be matched with any records.</p>
    </div>
    <a href="/" class="inline-block bg-indigo-500 text-white hover:bg-white hover:text-black text-[13px] font-bold uppercase tracking-widest py-2.5 px-4 rounded-lg transition-colors">Back to Explore</a>
  </div>
{/if}
