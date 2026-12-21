<script lang="ts">
  import { auth } from '$lib/atproto/auth.svelte';
  import type { Game } from '$lib/igdb/types';
  import FeedItem from '$lib/components/FeedItem.svelte';
  import GameCard from '$lib/components/GameCard.svelte';
  import LoggingModal from '$lib/components/LoggingModal.svelte';
  import { goto } from '$app/navigation';
  import { onDestroy } from 'svelte';
  import { toast } from '$lib/toast.svelte';
  import { slide } from 'svelte/transition';
  import { readCachedValue, writeCachedValue } from '$lib/browser/cache';
  import { resolveAvatar } from '$lib/avatar';
  import { SKYLOG_COLLECTIONS } from '$lib/atproto/collections';
  import { blueskyPostUrlFromAtUri } from '$lib/atproto/blueskyPostLinks';
  import { registerManagedAtprotoRecord } from '$lib/atproto/managedRecords';
  import { deleteReviewRecords } from '$lib/atproto/reviewDeletion';
  import { createEmptyHiddenSubjectMap, loadHiddenSubjectMap, type HiddenSubjectMap } from '$lib/moderation/client';
  import { getGameHref } from '$lib/games';
  import { loginForGame } from '$lib/loginReturn';
  import { getReviewEntryUrl } from '$lib/siteLinks';
  import { buildBlueskyPostText, buildBlueskyStatsReply } from '$lib/blueskyPostText';
  import { createReviewImageBlob, createShareCardBlob } from '$lib/shareCard';

  let { data } = $props();
  const POPULAR_CACHE_TTL = 1000 * 60 * 60 * 6;

  // Offline caching for popular games
  let displayPopularGames = $state<Game[]>([]);

  // Svelte 5 reactive states
  let rawLogs = $state<any[]>([]);
  let activeSort = $state<'latest' | 'popular'>('latest');
  const logs = $derived.by(() => {
    const arr = [...rawLogs];
    if (activeSort === 'popular') {
      return arr.sort((a, b) => {
        const popA = (a.likeCount || 0) + (a.repostCount || 0);
        const popB = (b.likeCount || 0) + (b.repostCount || 0);
        if (popB !== popA) return popB - popA;
        return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
      });
    }
    return arr.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
  });
  let isLoadingFeed = $state(true);
  let feedError = $state<'auth_required' | 'error' | null>(null);
  let nextCursor = $state<string | null>(null);
  let isLoadingMore = $state(false);
  let activeLoggingGame = $state<Game | null>(null);
  let isModalOpen = $state(false);
  let popularGamesController: AbortController | null = null;
  let hiddenSubjects = $state<HiddenSubjectMap>(createEmptyHiddenSubjectMap());
  let hasUsedInitialPopularGames = false;
  let hasUsedInitialGlobalFeed = false;

  // Active filter chip selection
  let activeFilter = $state('Recent Releases');

  $effect(() => {
    displayPopularGames = data.initialPopularGames ?? [];
  });

  // Fetch popular games when active filter changes
  $effect(() => {
    const filter = activeFilter;
    if (
      !hasUsedInitialPopularGames &&
      filter === 'Recent Releases' &&
      Array.isArray(data.initialPopularGames) &&
      data.initialPopularGames.length > 0
    ) {
      hasUsedInitialPopularGames = true;
      return;
    }
    hasUsedInitialPopularGames = true;
    loadPopularGames(filter);
  });

  async function loadPopularGames(filter: string) {
    const cacheKey = `skylog_popular_cache_${filter.replace(/\s+/g, '_').toLowerCase()}`;
    const cached = readCachedValue<Game[]>(cacheKey);
    if (cached) {
      displayPopularGames = cached;
    }

    popularGamesController?.abort();
    popularGamesController = new AbortController();

    try {
      const res = await fetch(`/api/igdb/popular?filter=${encodeURIComponent(filter)}`, {
        signal: popularGamesController.signal
      });
      if (res.ok) {
        const gamesList = await res.json();
        if (gamesList.length > 0) {
          displayPopularGames = gamesList;
          writeCachedValue(cacheKey, gamesList, POPULAR_CACHE_TTL);
        }
      }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') {
        console.error(`Failed to load popular games for filter ${filter}:`, e);
      }
    }
  }

  // Feed tabs state
  let activeFeedTab = $state<'global' | 'following'>('global');
  let feedRetryKey = $state(0);

  $effect(() => {
    rawLogs = (data.initialFeedPosts ?? []).filter((log: any) => !hiddenSubjects.byId.has(log.id));
    nextCursor = data.initialFeedNextCursor ?? null;
    isLoadingFeed = false;
  });

  // Fetch Skylog lexicon records for the appview.
  $effect(() => {
    // Svelte 5 dependencies
    const tab = activeFeedTab;
    const _retryKey = feedRetryKey;
    const followingUserDid = tab === 'following' ? auth.user?.did : null;
    void followingUserDid;

    if (!hasUsedInitialGlobalFeed && tab === 'global' && _retryKey === 0) {
      hasUsedInitialGlobalFeed = true;
      return;
    }
    hasUsedInitialGlobalFeed = true;

    async function loadLiveFeed() {
      isLoadingFeed = true;
      feedError = null;
      try {
        let managedLogs: any[] = [];
        let nextCursorVal: string | null = null;

        if (tab === 'following') {
          // Wait for auth restore to complete before deciding
          await auth.restorePromise;
          const authedDid = auth.user?.did;

          if (!authedDid) {
            feedError = 'auth_required';
            rawLogs = [];
            nextCursor = null;
            return;
          }

          const headers: Record<string, string> = {};
          const serviceAuthToken = await auth.getServiceAuthToken();
          if (serviceAuthToken) {
            headers.Authorization = `Bearer ${serviceAuthToken}`;
          }
          const logsRes = await fetch('/api/skylog/logs?limit=30&following=1', { headers });
          if (logsRes.status === 401) {
            feedError = 'auth_required';
            rawLogs = [];
            nextCursor = null;
            return;
          }
          const logsData = await logsRes.json().catch(() => ({}));
          if (!logsRes.ok) throw new Error(logsData?.error || 'Failed to load following feed');
          managedLogs = Array.isArray(logsData.logs) ? logsData.logs : [];
          nextCursorVal = logsData.nextCursor || null;
        } else {
          const managedRes = await fetch('/api/skylog/logs?limit=30');
          const managedData = await managedRes.json().catch(() => ({}));
          if (!managedRes.ok) throw new Error(managedData?.error || 'Failed to load global feed');
          managedLogs = Array.isArray(managedData.logs) ? managedData.logs : [];
          nextCursorVal = managedData.nextCursor || null;
        }

        rawLogs = managedLogs.filter((log: any) => !hiddenSubjects.byId.has(log.id));
        nextCursor = nextCursorVal;
      } catch (e: any) {
        console.warn('Failed to load Skylog activity feed:', e);
        // Only show auth_required for the following tab, never for global
        if (tab === 'following') {
          feedError = 'auth_required';
        } else {
          feedError = 'error';
        }
        rawLogs = [];
        nextCursor = null;
      } finally {
        isLoadingFeed = false;
      }
    }

    loadLiveFeed();
  });

  async function loadMore() {
    if (isLoadingMore || !nextCursor) return;
    isLoadingMore = true;
    try {
      const tab = activeFeedTab;
      const authedDid = auth.user?.did;
      
      let url = `/api/skylog/logs?limit=30&cursor=${encodeURIComponent(nextCursor)}`;
      const headers: Record<string, string> = {};
      
      if (tab === 'following') {
        if (!authedDid) {
          feedError = 'auth_required';
          return;
        }
        url += '&following=1';
        const serviceAuthToken = await auth.getServiceAuthToken();
        if (serviceAuthToken) {
          headers.Authorization = `Bearer ${serviceAuthToken}`;
        }
      }
      
      const res = await fetch(url, { headers });
      if (res.ok) {
        const data = await res.json();
        let nextLogs = Array.isArray(data.logs) ? data.logs : [];
        
        const filtered = nextLogs.filter((log: any) => !hiddenSubjects.byId.has(log.id));
        rawLogs = [...rawLogs, ...filtered];
        nextCursor = data.nextCursor || null;
      }
    } catch (e) {
      console.warn('Failed to load more logs:', e);
    } finally {
      isLoadingMore = false;
    }
  }

  function logRecordToFeedItem(input: {
    uri: string;
    cid?: string;
    record: Record<string, any>;
    user: NonNullable<typeof auth.user>;
  }) {
    return {
      id: input.uri,
      uri: input.uri,
      cid: input.cid || '',
      user: {
        handle: input.user.handle,
        displayName: input.user.displayName || input.user.handle,
        avatar: resolveAvatar(input.user.avatar, input.user.displayName, input.user.handle)
      },
      game: {
        id: String(input.record.gameId || ''),
        title: String(input.record.gameTitle || 'Tracked Game'),
        coverUrl: typeof input.record.gamePoster === 'string' ? input.record.gamePoster : undefined,
        slug: getGameHref({
          id: String(input.record.gameId || ''),
          title: String(input.record.gameTitle || 'Tracked Game')
        }).split('/').pop()
      },
      status: String(input.record.status || 'completed'),
      rating: typeof input.record.rating === 'number' ? input.record.rating : undefined,
      review: typeof input.record.review === 'string' ? input.record.review : '',
      spoiler: Boolean(input.record.spoiler),
      hoursPlayed: typeof input.record.hoursPlayed === 'number' ? input.record.hoursPlayed : undefined,
      platform: typeof input.record.platform === 'string' ? input.record.platform : undefined,
      recommended: typeof input.record.recommended === 'boolean' ? input.record.recommended : undefined,
      difficulty: typeof input.record.difficulty === 'string' ? input.record.difficulty : undefined,
      replayCount: typeof input.record.replayCount === 'number' ? input.record.replayCount : undefined,
      wouldReplay: typeof input.record.wouldReplay === 'boolean' ? input.record.wouldReplay : undefined,
      mood: typeof input.record.mood === 'string' ? input.record.mood : undefined,
      createdAt: typeof input.record.createdAt === 'string' ? input.record.createdAt : new Date().toISOString(),
      postUri: typeof input.record.blueskyPostUri === 'string'
        ? blueskyPostUrlFromAtUri(input.record.blueskyPostUri, input.user.handle)
        : undefined,
      likeCount: 0,
      repostCount: 0,
      source: 'skylog_record'
    };
  }

  function upsertVisibleFeedLog(log: any) {
    if (hiddenSubjects.byId.has(log.id)) return;
    rawLogs = [log, ...rawLogs.filter((item: any) => item.id !== log.id)];
  }

  let existingLogForGame = $state<any | null>(null);
  let isCheckingExistingLog = $state(false);

  async function openLoggingModal(game: Game) {
    await auth.restorePromise;

    if (!auth.user?.authenticated) {
      goto(loginForGame(getGameHref(game)));
      return;
    }

    isCheckingExistingLog = true;
    existingLogForGame = null;
    try {
      const res = await auth.agent.api.com.atproto.repo.listRecords({
        repo: auth.user.did,
        collection: SKYLOG_COLLECTIONS.gameLog,
        limit: 100
      });
      const records = Array.isArray(res.data.records) ? res.data.records : [];
      let targetId = String(game.id).trim();
      if (!targetId.startsWith('igdb-') && !targetId.startsWith('rawg-')) {
        targetId = `igdb-${targetId}`;
      }
      const match = records.find((r: any) => {
        let rGameId = String(r.value.gameId || '').trim();
        if (rGameId && !rGameId.startsWith('igdb-') && !rGameId.startsWith('rawg-')) {
          rGameId = `igdb-${rGameId}`;
        }
        return rGameId === targetId;
      });
      if (match) {
        existingLogForGame = {
          uri: match.uri,
          cid: match.cid,
          ...match.value
        };
      }
    } catch (err) {
      console.warn('Failed to fetch existing log:', err);
    } finally {
      isCheckingExistingLog = false;
    }

    activeLoggingGame = game;
    isModalOpen = true;
  }

  function createHorizontalCardBlob(imageUrl: string): Promise<Blob> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous'; // Required so the canvas is not tainted by cross-origin loads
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

        // 1. Draw blurred background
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

        // 2. Add dark overlay to dim background
        ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
        ctx.fillRect(0, 0, width, height);

        // 3. Draw centered cover image with padding/margins
        const padY = 50;
        const targetH = height - (padY * 2);
        const targetW = targetH * imgAspect;
        const targetX = (width - targetW) / 2;
        const targetY = padY;

        // Draw shadow container
        ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
        ctx.shadowBlur = 30;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 10;

        // Draw background for the poster cover card
        ctx.fillStyle = '#0A0A0A';
        ctx.fillRect(targetX, targetY, targetW, targetH);

        // Reset shadow
        ctx.shadowColor = 'transparent';
        ctx.shadowBlur = 0;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 0;

        // Draw centered cover image
        ctx.drawImage(img, targetX, targetY, targetW, targetH);

        // Draw border
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
        ctx.lineWidth = 2;
        ctx.strokeRect(targetX, targetY, targetW, targetH);

        // Convert canvas to blob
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
    if (!activeLoggingGame || !auth.user) return;
    await auth.restorePromise;
    if (!(await auth.ensureWritableSession())) {
      isModalOpen = false;
      toast.show('Please sign in again before saving logs.', 'error');
      goto('/login');
      return;
    }

    const userDid = auth.user.did;

    // Optimistic UI update: close modal and show toast immediately
    isModalOpen = false;
    const gameToLog = activeLoggingGame;
    activeLoggingGame = null;

    const existingLog = existingLogForGame;

    toast.show(existingLog ? `Updating log for "${gameToLog.title}"...` : `Saving "${gameToLog.title}"...`, 'info');

    try {
        const agent = auth.agent;
        const normalizedHoursPlayed = logData.status === 'wishlist' ? undefined : logData.hoursPlayed || undefined;
        let createdPostUri = existingLog ? existingLog.blueskyPostUri : '';
        let createdPostCid = existingLog ? existingLog.blueskyPostCid : '';
        let createdReplyUri = existingLog?.blueskyReplyUri || '';
        let createdReplyCid = existingLog?.blueskyReplyCid || '';
        let statsReplyFailed = false;
        let record = {
          $type: SKYLOG_COLLECTIONS.gameLog,
          gameId: gameToLog.id,
          gameTitle: gameToLog.title,
          gamePoster: gameToLog.coverUrl,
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
          createdAt: existingLog ? existingLog.createdAt : new Date().toISOString(),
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
          const repoRes = await agent.api.com.atproto.repo.createRecord({
            repo: userDid,
            collection: SKYLOG_COLLECTIONS.gameLog,
            record
          });
          savedUri = repoRes.data.uri;
          savedCid = repoRes.data.cid;
        }

        const registeredLog = await registerManagedAtprotoRecord({
          uri: savedUri,
          cid: savedCid,
          subjectType: 'game_log',
          recordValue: record,
          createdAt: record.createdAt
        });
        if (!registeredLog) {
          toast.show('Saved to Bluesky, but Skylog feed sync failed. Try refreshing your session if it does not appear.', 'error');
        } else if (auth.user) {
          upsertVisibleFeedLog(logRecordToFeedItem({
            uri: savedUri,
            cid: savedCid,
            record,
            user: auth.user
          }));
        }

        if (logData.shareToBluesky) {
          const reviewUrl = getReviewEntryUrl({
            handle: auth.user.handle,
            recordUri: savedUri,
            currentOrigin: window.location.origin
          });
          const postText = buildBlueskyPostText({
            status: logData.status,
            gameTitle: gameToLog.title,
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
            gameTitle: gameToLog.title,
            hoursPlayed: normalizedHoursPlayed,
            gameUrl: reviewUrl
          });
          // The link exists even when the cover is missing or cannot be uploaded.
          let linkCardEmbed: any = statsReply.embed;
          if (gameToLog.coverUrl) {
            try {
              const proxiedUrl = `${window.location.origin}/api/proxy/image?url=${encodeURIComponent(gameToLog.coverUrl)}`;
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
            const highResCoverUrl = gameToLog.coverUrl ? gameToLog.coverUrl.replace(/t_[^/]+/, 't_original') : undefined;
            const proxiedUrl = highResCoverUrl
              ? `${window.location.origin}/api/proxy/image?url=${encodeURIComponent(highResCoverUrl)}`
              : undefined;

            const shareCardBlob = await createShareCardBlob({
              coverUrl: proxiedUrl,
              gameTitle: gameToLog.title,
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
                  alt: `${gameToLog.title} review`,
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
          const registeredUpdatedLog = await registerManagedAtprotoRecord({
            uri: savedUri,
            cid: updateRes.data.cid,
            subjectType: 'game_log',
            recordValue: record,
            createdAt: record.createdAt
          });
          if (registeredUpdatedLog && auth.user) {
            upsertVisibleFeedLog(logRecordToFeedItem({
              uri: savedUri,
              cid: updateRes.data.cid,
              record,
              user: auth.user
            }));
          }
        }

        if (statsReplyFailed) {
          toast.show('Review saved and shared, but Bluesky could not publish the stats reply.', 'error');
        } else {
          toast.show(existingLog ? `Updated log for "${gameToLog.title}"!` : `Logged "${gameToLog.title}" successfully!`, 'success');
        }
    } catch (e: any) {
      console.error('Failed to commit ATProto log record:', e);
      toast.show(`Failed to save log: ${e.message}`, 'error');
    }
  }

  onDestroy(() => {
    popularGamesController?.abort();
  });

  $effect(() => {
    loadHiddenSubjectMap().then((map) => {
      hiddenSubjects = map;
      rawLogs = rawLogs.filter((log) => !map.byId.has(log.id));
    });
  });
</script>

<svelte:head>
  <title>skylog — Decentralized Game Tracking, Reviews & Communities</title>
  <meta name="description" content="A calmer social platform for gaming logs, reviews, and community discussions powered by AT Protocol and Bluesky." />
  <meta property="og:title" content="skylog — Decentralized Game Tracking & Reviews" />
  <meta property="og:description" content="Log games, rate and review what you play, and keep your gaming history in your AT Protocol repo. Sharing to Bluesky is optional." />
  <meta property="og:type" content="website" />
</svelte:head>

<div class="space-y-8 mt-6 lg:mt-8">
  <!-- Premium Hero -->
  <section class="relative overflow-hidden rounded-2xl bg-[var(--color-base-surface)] border border-[var(--color-border)] shadow-sm py-8 px-5 sm:py-12 sm:px-8 flex flex-col items-center text-center transition-all">
    <!-- Ambient background glow -->
    <div class="absolute inset-0 pointer-events-none bg-gradient-to-b from-[var(--color-base-raised)] to-transparent opacity-50"></div>
    
    <div class="relative z-10 grid w-full items-center gap-8 lg:grid-cols-2 lg:gap-12">
      
      <!-- Hero Text -->
      <div class="space-y-4 flex flex-col items-center lg:items-start lg:text-left">
        <h1 class="font-sans font-extrabold text-[24px] sm:text-[32px] md:text-[40px] leading-[1.1] tracking-tight text-[var(--color-text-primary)]">
          Your next game deserves a story.
        </h1>
        <p class="font-sans text-[14px] sm:text-[15px] leading-relaxed text-[var(--color-text-secondary)] mx-auto max-w-xl">
          Log what you play, share your reviews, and find people to play with. Start with one game and make Skylog yours.
        </p>
        <div class="pt-4 flex w-full flex-col items-center justify-center gap-3 sm:flex-row lg:justify-start">
          <a href="/games/search" class="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#0085ff] px-5 py-2.5 text-[14px] font-semibold text-[var(--color-text-inverted)] shadow-xs transition-colors hover:bg-[#006fdb] sm:w-auto">
            {auth.user?.authenticated ? 'Log your next game' : 'Log your first game'}
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14m-6-6 6 6-6 6" /></svg>
          </a>
          <a href="/about" class="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--color-base-raised)] px-5 py-2.5 text-[14px] font-semibold text-[var(--color-text-primary)] shadow-xs border border-[var(--color-border)] transition-colors hover:bg-[var(--color-base-surface)] sm:w-auto">
            About Skylog
          </a>
        </div>
        {#if !auth.user?.authenticated}
          <p class="text-[12px] leading-relaxed text-[var(--color-text-secondary)] mt-3">Pick a game first. Connect with Bluesky when you’re ready to save.</p>
        {/if}
      </div>

      <figure class="min-w-0 w-full max-w-[22rem] justify-self-center text-left">
        <div class="overflow-hidden rounded-xl border border-[var(--color-border)] bg-[var(--color-base-surface)] p-2 shadow-sm sm:p-2.5">
          <div class="mb-1.5 flex items-center gap-2">
            <img src="https://cdn.bsky.app/img/avatar/plain/did:plc:hwjmqz33ptytilr6zk7e4z7a/bafkreicyfzv6nms7dx55d23mg62l6747ygq6ismujrfuqffigcx5i7neky" alt="" width="24" height="24" class="h-6 w-6 shrink-0 rounded-full object-cover" />
            <div class="min-w-0 flex-1">
              <a href="https://bsky.app/profile/darshanbharat.bsky.social" target="_blank" rel="noopener noreferrer" class="text-[11px] font-semibold text-[var(--color-text-primary)] hover:underline">Darshan</a>
              <p class="truncate text-[10px] text-[var(--color-text-secondary)]">@darshanbharat.bsky.social</p>
            </div>
          </div>
          <p class="mb-1.5 text-[11px] leading-snug text-[var(--color-text-primary)]">This is the best arcade racer and everyone must try this for its casual racing. The English countryside is beautiful. The Lego DLC is awesome and I play it exclusively.</p>
          <a href="https://bsky.app/profile/darshanbharat.bsky.social/post/3mszsjxd5pc2o" target="_blank" rel="noopener noreferrer" class="block overflow-hidden rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0085ff]" aria-label="View Darshan’s Forza Horizon 4 review on Bluesky (opens in a new tab)">
            <img src="https://cdn.bsky.app/img/feed_fullsize/plain/did:plc:hwjmqz33ptytilr6zk7e4z7a/bafkreifeyivvbcypl7oqnb5pi3lfjfpxol2iruk5thfdocr6beh7pl3knq" width="1200" height="630" alt="Forza Horizon 4 review" class="w-full h-auto" />
          </a>
        </div>
        <figcaption class="mt-1 text-center text-[10px] leading-relaxed text-[var(--color-text-secondary)] hidden sm:block">Your game log, ready to share to Bluesky.</figcaption>
      </figure>

    </div>
  </section>

  <div class="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
    <!-- Left Side: Community Feed -->
    <div class="lg:col-span-7 xl:col-span-8 space-y-5">
      <!-- Feed header: tabs + sort -->
      <div class="flex items-center justify-between flex-wrap gap-3 pb-3 border-b border-[var(--color-border)]">
        <!-- Tab pills -->
        <div class="flex items-center gap-1 p-1 rounded-xl bg-[var(--color-base-raised)] border border-[var(--color-border)] shadow-2xs">
          <button
            onclick={() => activeFeedTab = 'global'}
            class="px-4 py-1.5 text-[12.5px] font-bold rounded-lg transition-all cursor-pointer"
            style="{activeFeedTab === 'global' ? 'background: var(--color-base-surface); color: var(--color-text-primary); box-shadow: var(--shadow-xs); border: 1px solid var(--color-border);' : 'color: var(--color-text-secondary); background: transparent; border: 1px solid transparent;'}"
          >
            Global Activity
          </button>

          {#if auth.user}
            <button
              onclick={() => activeFeedTab = 'following'}
              class="px-4 py-1.5 text-[12.5px] font-semibold rounded-lg transition-all cursor-pointer"
              style="{activeFeedTab === 'following' ? 'background: var(--color-base-surface); color: var(--color-text-primary); box-shadow: var(--shadow-xs); border: 1px solid var(--color-border);' : 'color: var(--color-text-secondary); background: transparent; border: 1px solid transparent;'}"
            >
              Following
            </button>
          {/if}
        </div>

        <!-- Sort buttons -->
        <div class="flex items-center gap-1">
          {#if activeFeedTab === 'global'}
            {#each (['latest', 'popular'] as const) as sort}
              <button
                onclick={() => activeSort = sort}
                class="px-3 py-1 text-[12px] font-semibold rounded-lg transition-all capitalize cursor-pointer"
                style="{activeSort === sort ? 'color: var(--color-text-primary); background: var(--color-base-surface); border: 1px solid var(--color-border-strong); box-shadow: var(--shadow-xs);' : 'color: var(--color-text-tertiary); background: transparent; border: 1px solid transparent;'}"
              >
                {sort}
              </button>
            {/each}
          {/if}
        </div>
      </div>

      <!-- Feed body -->
      {#if isLoadingFeed}
        <div class="space-y-3">
          {#each Array(3) as _}
            <div class="animate-pulse flex gap-4 p-5 rounded-2xl surface-card border border-[var(--color-border)] shadow-xs">
              <div class="w-20 flex-shrink-0 poster-aspect rounded-xl bg-[var(--color-base-raised)]"></div>
              <div class="flex-grow space-y-3 py-1">
                <div class="flex justify-between items-center gap-4">
                  <div class="h-3.5 w-32 rounded-full bg-[var(--color-base-raised)]"></div>
                  <div class="h-3.5 w-20 rounded-full bg-[var(--color-base-raised)]"></div>
                </div>
                <div class="h-3 w-40 rounded-full bg-[var(--color-base-raised)]"></div>
                <div class="h-10 w-full rounded-lg bg-[var(--color-base-raised)]"></div>
              </div>
            </div>
          {/each}
        </div>
      {:else if feedError === 'auth_required'}
        <div class="rounded-2xl p-10 text-center flex flex-col items-center justify-center gap-5 max-w-lg mx-auto surface-card border border-[var(--color-border)] shadow-xs">
          <div class="w-12 h-12 rounded-full flex items-center justify-center bg-[var(--color-accent-subtle)] border border-[var(--color-border)]">
            <span class="material-symbols-outlined text-[24px] text-[var(--color-text-primary)]">key</span>
          </div>
          <div class="space-y-1.5">
            <h3 class="text-[17px] font-bold text-[var(--color-text-primary)]">Sign in to see your feed</h3>
            <p class="text-[14px] text-[var(--color-text-secondary)]">
              The following feed uses your Bluesky identity to show only people you follow.
            </p>
          </div>
          <a href="/login" class="rounded-xl px-6 py-2.5 text-[14px] font-bold transition-all bg-[var(--color-text-primary)] text-[var(--color-base-surface)] shadow-xs hover:opacity-90">
            Continue with Bluesky
          </a>
        </div>
      {:else if feedError === 'error'}
        <div class="rounded-2xl p-10 text-center flex flex-col items-center justify-center gap-5 max-w-lg mx-auto surface-card border border-[var(--color-border)] shadow-xs">
          <div class="w-12 h-12 rounded-full flex items-center justify-center bg-red-50 border border-red-200">
            <span class="material-symbols-outlined text-[24px] text-red-600">wifi_off</span>
          </div>
          <div class="space-y-1.5">
            <h3 class="text-[17px] font-bold text-[var(--color-text-primary)]">Feed Unavailable</h3>
            <p class="text-[14px] text-[var(--color-text-secondary)]">Something went wrong loading the activity feed.</p>
          </div>
          <button
            onclick={() => { feedError = null; feedRetryKey++; }}
            class="rounded-xl px-6 py-2.5 text-[14px] font-bold transition-all bg-[var(--color-text-primary)] text-[var(--color-base-surface)] shadow-xs cursor-pointer hover:opacity-90"
          >
            Try again
          </button>
        </div>
      {:else if logs.length > 0}
        <div class="flex flex-col gap-3.5">
          {#each logs as log (log.id)}
            <div transition:slide|local={{ duration: 250 }}>
              <FeedItem
                uri={log.id}
                cid={log.cid}
                user={log.user}
                game={{ ...log.game, slug: log.game?.slug }}
                status={log.status}
                rating={log.rating}
                review={log.review}
                hoursPlayed={log.hoursPlayed}
                platform={log.platform}
                recommended={log.recommended}
                difficulty={log.difficulty}
                replayCount={log.replayCount}
                wouldReplay={log.wouldReplay}
                mood={log.mood}
                spoiler={log.spoiler}
                createdAt={log.createdAt}
                postUri={log.postUri}
                likeCount={log.likeCount}
                repostCount={log.repostCount}
                viewerLike={log.viewerLike}
                viewerRepost={log.viewerRepost}
                onDelete={(uri) => { rawLogs = rawLogs.filter(l => l.id !== uri); }}
                onAdminDelete={(uri) => { rawLogs = rawLogs.filter(l => l.id !== uri); }}
              />
            </div>
          {/each}
        </div>

        {#if nextCursor}
          <div class="mt-4 text-center">
            <button
              onclick={loadMore}
              disabled={isLoadingMore}
              class="w-full sm:w-auto rounded-xl px-8 py-2.5 text-[14px] font-bold transition-all surface-card border border-[var(--color-border)] text-[var(--color-text-primary)] hover:border-[var(--color-border-strong)] shadow-xs disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              {isLoadingMore ? 'Loading…' : 'Load more activity'}
            </button>
          </div>
        {/if}
      {:else}
        <div class="rounded-2xl p-12 text-center flex flex-col items-center justify-center gap-4 surface-card border border-[var(--color-border)] shadow-xs">
          <div class="w-10 h-10 rounded-xl flex items-center justify-center bg-[var(--color-base-raised)] border border-[var(--color-border)]">
            <span class="material-symbols-outlined text-[20px] text-[var(--color-text-tertiary)]">rss_feed</span>
          </div>
          <div class="space-y-1">
            <h3 class="text-[16px] font-bold text-[var(--color-text-primary)]">Nothing here yet</h3>
            <p class="text-[14px] text-[var(--color-text-secondary)]">No Skylog records are available for this feed yet.</p>
          </div>
        </div>
      {/if}
    </div>

    <!-- Right Side: Popular Games -->
    <div class="lg:col-span-5 xl:col-span-4 space-y-5" style="border-top: none; padding-left: 0;">
      <div class="space-y-3.5 pb-3 border-b border-[var(--color-border)]">
        <!-- Sidebar header -->
        <div class="flex items-baseline justify-between">
          <h2 class="text-[17px] font-extrabold text-[var(--color-text-primary)] tracking-tight">Popular</h2>
          <a href="/games/search" class="text-[12.5px] font-bold flex items-center gap-1 text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] transition-colors">
            View all <span class="material-symbols-outlined text-[14px]">arrow_forward</span>
          </a>
        </div>

        <!-- Filter chips -->
        <div class="hide-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
          {#each ['Recent Releases', 'This Month', 'This Year', 'All Time'] as chip}
            <button
              onclick={() => activeFilter = chip}
              class="inline-flex items-center justify-center whitespace-nowrap px-3.5 py-1.5 text-[12px] font-semibold rounded-full transition-all cursor-pointer shadow-2xs"
              style="{activeFilter === chip ? 'background: var(--color-text-primary); color: var(--color-base-surface);' : 'background: var(--color-base-raised); color: var(--color-text-secondary); border: 1px solid var(--color-border);'}"
            >
              {chip}
            </button>
          {/each}
        </div>
      </div>

      <!-- Popular Games Grid: 2-column on desktop for optimal bento proportions -->
      <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 gap-3.5 sm:gap-4">
        {#each displayPopularGames as game (game.id)}
          <div class="group relative hover:z-30">
            <GameCard
              id={game.id}
              slug={game.slug}
              title={game.title}
              coverUrl={game.coverUrl}
              releaseYear={game.releaseYear}
              rating={game.rating}
              metacritic={game.metacritic}
              summary={game.summary}
              genres={game.genres}
              platforms={game.genres}
            />
            <button
              type="button"
              onclick={(e) => { e.preventDefault(); e.stopPropagation(); openLoggingModal(game); }}
              class="absolute top-2 right-2 z-30 opacity-0 group-hover:opacity-100 rounded-full px-2.5 py-1 text-[11px] font-bold shadow-md transition-all duration-150 cursor-pointer"
              style="background: var(--color-text-primary); color: var(--color-base-surface);"
            >
              + Log
            </button>
          </div>
        {/each}
      </div>
    </div>
  </div>
</div>

<LoggingModal
  bind:isOpen={isModalOpen}
  game={activeLoggingGame}
  mode={existingLogForGame ? 'edit' : 'create'}
  initialData={existingLogForGame}
  onClose={() => isModalOpen = false}
  onSave={saveGameLog}
/>

