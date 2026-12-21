<script lang="ts">
  import { page } from '$app/state';
  import Skeletons from '$lib/components/Skeletons.svelte';
  import { auth } from '$lib/atproto/auth.svelte';
  import FeedItem from '$lib/components/FeedItem.svelte';
  import { toast } from '$lib/toast.svelte';
  import { resolveAvatar } from '$lib/avatar';
  import { SKYLOG_COLLECTIONS } from '$lib/atproto/collections';
  import { resolveLiveBlueskyPostUrls, resolveSkylogRecordPostUrl } from '$lib/atproto/blueskyPostLinks';

  const handle = $derived(page.params.handle as string);
  const encodedUri = $derived(page.params.uri as string);
  const targetUri = $derived(decodeURIComponent(encodedUri));
  const initialPageData = page.data as any;
  const initialData = $derived(page.data as any);

  let entry = $state<any>(initialPageData.initialEntry ?? null);
  let profile = $state<any>(initialPageData.initialProfile ?? null);
  let isLoading = $state(!initialPageData.initialEntry && !initialPageData.initialError);
  let error = $state(initialPageData.initialError ?? '');

  function copyAtUri() {
    if (!targetUri) return;
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(targetUri);
      toast.show('AT URI copied.', 'success');
    }
  }

  function findBestGameMatch(text: string, cid?: string, coverUrl?: string) {
    const title = text
      .replace(/(?:🎮|🏆|❌|📥|💖)\s*(?:Playing|Completed|Dropped|Added to Backlog|Added to Wishlist|Logged):\s*/gi, '')
      .split('\n')[0]
      ?.trim();

    return {
      id: cid ? `bsky-${cid}` : `bsky-${Math.random().toString(36).slice(2, 8)}`,
      title: title || 'Untitled entry',
      coverUrl
    };
  }

  function parseAtUri(uri: string) {
    if (!uri.startsWith('at://')) return null;
    const [repo, collection, rkey] = uri.replace('at://', '').split('/');
    if (!repo || !collection || !rkey) return null;
    return { repo, collection, rkey };
  }

  function skylogRecordToEntry(item: { uri: string; cid?: string; value: any }, profileData: any) {
    const val = item.value || {};
    let gameId = String(val.gameId ?? '').trim();
    if (gameId && !gameId.startsWith('igdb-') && !gameId.startsWith('rawg-')) {
      gameId = `igdb-${gameId}`;
    }

    return {
      id: item.uri,
      cid: item.cid || '',
      user: {
        handle,
        displayName: profileData.displayName || handle,
        avatar: resolveAvatar(profileData.avatar, profileData.displayName, handle)
      },
      game: {
        id: gameId || `skylog-${item.cid || item.uri}`,
        title: val.gameTitle || val.title || 'Untitled entry',
        coverUrl: val.gamePoster || val.coverUrl || ''
      },
      status: val.status || 'completed',
      rating: val.rating,
      review: val.review || val.text || '',
      spoiler: val.spoiler || false,
      hoursPlayed: val.hoursPlayed,
      platform: typeof val.platform === 'string' ? val.platform : undefined,
      recommended: val.recommended,
      difficulty: val.difficulty,
      replayCount: val.replayCount,
      wouldReplay: val.wouldReplay,
      mood: val.mood,
      createdAt: val.createdAt || new Date().toISOString(),
      postUri: '',
      likeCount: 0,
      repostCount: 0,
      viewerLike: undefined,
      viewerRepost: undefined
    };
  }

  function feedPostToEntry(item: { uri: string; cid?: string; value: any }, profileData: any) {
    const val = item.value || {};
    const text = String(val.text || '');
    const lower = text.toLowerCase();
    let status: 'playing' | 'completed' | 'dropped' | 'backlog' | 'wishlist' = 'completed';
    if (lower.includes('playing') || lower.includes('started') || lower.includes('stream')) status = 'playing';
    else if (lower.includes('wishlist')) status = 'wishlist';
    else if (lower.includes('backlog')) status = 'backlog';
    else if (lower.includes('dropped') || lower.includes('quit') || lower.includes('stopped')) status = 'dropped';

    let coverUrl: string | undefined = undefined;
    if (Array.isArray(val.embed?.images) && val.embed.images.length > 0) {
      coverUrl = val.embed.images[0].thumb || val.embed.images[0].fullsize;
    } else if (val.embed?.external?.thumb) {
      coverUrl = val.embed.external.thumb;
    }

    const matchedGame = findBestGameMatch(text, item.cid, coverUrl);
    return {
      id: item.uri,
      cid: item.cid || '',
      user: {
        handle,
        displayName: profileData.displayName || handle,
        avatar: resolveAvatar(profileData.avatar, profileData.displayName, handle)
      },
      game: matchedGame,
      status,
      rating: undefined,
      review: text,
      spoiler: !!val.spoiler || lower.includes('#spoiler') || lower.includes('[spoiler]'),
      hoursPlayed: undefined,
      platform: undefined,
      recommended: undefined,
      difficulty: undefined,
      replayCount: undefined,
      wouldReplay: undefined,
      mood: undefined,
      createdAt: val.createdAt || new Date().toISOString(),
      postUri: `https://bsky.app/profile/${handle}/post/${item.uri.split('/').pop()}`,
      likeCount: 0,
      repostCount: 0,
      viewerLike: undefined,
      viewerRepost: undefined
    };
  }

  function groupMessageToEntry(item: { uri: string; cid?: string; value: any }, profileData: any) {
    const val = item.value || {};
    const gameTitle = String(val.gameTitle || val.gameId || 'Game chat message');
    return {
      id: item.uri,
      cid: item.cid || '',
      user: {
        handle,
        displayName: profileData.displayName || handle,
        avatar: resolveAvatar(profileData.avatar, profileData.displayName, handle)
      },
      game: {
        id: String(val.gameId || `message-${item.cid || item.uri}`),
        title: gameTitle,
        coverUrl: val.gamePoster || ''
      },
      status: 'playing' as const,
      rating: undefined,
      review: String(val.text || val.message || ''),
      spoiler: !!val.isSpoiler,
      hoursPlayed: undefined,
      platform: undefined,
      recommended: undefined,
      difficulty: undefined,
      replayCount: undefined,
      wouldReplay: undefined,
      mood: undefined,
      createdAt: val.createdAt || new Date().toISOString(),
      postUri: '',
      likeCount: 0,
      repostCount: 0,
      viewerLike: undefined,
      viewerRepost: undefined
    };
  }

  function recordToEntry(item: { uri: string; cid?: string; value: any }, profileData: any) {
    const parsed = parseAtUri(item.uri);
    const type = String(item.value?.$type || parsed?.collection || '');

    if (type === SKYLOG_COLLECTIONS.gameLog || type === SKYLOG_COLLECTIONS.review) {
      return skylogRecordToEntry(item, profileData);
    }

    if (type === SKYLOG_COLLECTIONS.groupMessage) {
      return groupMessageToEntry(item, profileData);
    }

    return skylogRecordToEntry(item, profileData);
  }

  async function getRecordByUri(uri: string) {
    const parsed = parseAtUri(uri);
    if (!parsed) return null;

    const res = await fetch(
      `/api/bsky/record?repo=${encodeURIComponent(parsed.repo)}&collection=${encodeURIComponent(parsed.collection)}&rkey=${encodeURIComponent(parsed.rkey)}`
    ).catch(() => null);

    if (!res?.ok) return null;

    const data = await res.json().catch(() => null);
    if (!data?.value) return null;

    return {
      uri: data.uri || uri,
      cid: data.cid || '',
      value: data.value
    };
  }

  async function loadEntry() {
    if (!handle || !targetUri) return;

    isLoading = true;
    error = '';
    entry = null;

    try {
      const agent = auth.agent;
      const parsedTarget = parseAtUri(targetUri);
      const [profileRes, repoLogsRes] = await Promise.all([
        agent.getProfile({ actor: handle }),
        agent.api.com.atproto.repo.listRecords({
          repo: handle,
          collection: SKYLOG_COLLECTIONS.gameLog,
          limit: 100
        }).catch(() => ({ data: { records: [] } }))
      ]);

      profile = profileRes.data;

      if (parsedTarget) {
        if (
          parsedTarget.collection !== SKYLOG_COLLECTIONS.gameLog &&
          parsedTarget.collection !== SKYLOG_COLLECTIONS.review &&
          parsedTarget.collection !== SKYLOG_COLLECTIONS.groupMessage
        ) {
          error = 'Only Skylog records can be opened here.';
          return;
        }

        const directRecord = await getRecordByUri(targetUri);

        if (directRecord?.value) {
          entry = recordToEntry(directRecord, profileRes.data);
          entry.postUri = await resolveSkylogRecordPostUrl(directRecord.value, profileRes.data.handle || handle);
          return;
        }
      }

      const livePostUrls = await resolveLiveBlueskyPostUrls(
        (repoLogsRes.data.records || []).map((item: any) => item.value?.blueskyPostUri),
        profileRes.data.handle || handle
      );
      const customLogs = (repoLogsRes.data.records || []).map((item: any) => {
        const val = item.value;
        const tags = Array.isArray(val.tags) ? val.tags : [];
        let gameId = String(val.gameId ?? '').trim();
        if (gameId && !gameId.startsWith('igdb-') && !gameId.startsWith('rawg-')) {
          gameId = `igdb-${gameId}`;
        }

        return {
          id: item.uri,
          cid: item.cid || '',
          user: {
            handle,
            displayName: profileRes.data.displayName || handle,
            avatar: resolveAvatar(profileRes.data.avatar, profileRes.data.displayName, handle)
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
          platform: typeof val.platform === 'string' ? val.platform : undefined,
          recommended: val.recommended,
          difficulty: val.difficulty,
          replayCount: val.replayCount,
          wouldReplay: val.wouldReplay,
          mood: val.mood,
          createdAt: val.createdAt || new Date().toISOString(),
          postUri: livePostUrls.get(val.blueskyPostUri),
          likeCount: 0,
          repostCount: 0,
          viewerLike: undefined,
          viewerRepost: undefined
        };
      });

      const feedLogs: any[] = [].map(({ post }: any) => {
        const text = post.record.text || '';
        const lower = text.toLowerCase();
        let status: 'playing' | 'completed' | 'dropped' | 'backlog' | 'wishlist' = 'completed';
        if (lower.includes('playing') || lower.includes('started') || lower.includes('stream')) status = 'playing';
        else if (lower.includes('wishlist')) status = 'wishlist';
        else if (lower.includes('backlog')) status = 'backlog';
        else if (lower.includes('dropped') || lower.includes('quit') || lower.includes('stopped')) status = 'dropped';

        const rating10Match = text.match(/(\d+)\s*\/\s*10/);
        const rating5Match = text.match(/(\d+)\s*\/\s*5/);
        const stars = (text.match(/⭐/g) || []).length;
        const rating = rating10Match
          ? Math.min(10, Math.max(1, parseInt(rating10Match[1])))
          : rating5Match
            ? Math.min(10, Math.max(1, parseInt(rating5Match[1]) * 2))
            : stars > 0
              ? Math.min(10, stars * 2)
              : undefined;

        let customCoverUrl: string | undefined = undefined;
        if (post.embed?.images?.length) {
          customCoverUrl = post.embed.images[0].thumb || post.embed.images[0].fullsize;
        } else if (post.embed?.external?.thumb) {
          customCoverUrl = post.embed.external.thumb;
        }

        const matchedGame = findBestGameMatch(text, post.cid, customCoverUrl);

        return {
          id: post.uri,
          cid: post.cid || '',
          user: {
            handle,
            displayName: profileRes.data.displayName || handle,
            avatar: resolveAvatar(profileRes.data.avatar, profileRes.data.displayName, handle)
          },
          game: matchedGame,
          status,
          rating,
          review: text,
          spoiler: !!post.record?.spoiler || lower.includes('#spoiler') || lower.includes('[spoiler]'),
          hoursPlayed: text.match(/(?:⏱️|playtime:|played:)\s*(\d+)\s*h/i)?.[1] ? parseInt(text.match(/(?:⏱️|playtime:|played:)\s*(\d+)\s*h/i)![1]) : undefined,
          platform: text.match(/(?:🎮\s*Platform:|platform:)\s*([^\n]+)/i)?.[1]?.trim(),
          recommended: undefined,
          difficulty: text.match(/(?:⚔️\s*Difficulty:|difficulty:)\s*([^\n]+)/i)?.[1]?.trim(),
          replayCount: text.match(/(?:🔁\s*Would Replay:|replays:)\s*(\d+)/i)?.[1] ? parseInt(text.match(/(?:🔁\s*Would Replay:|replays:)\s*(\d+)/i)![1]) : undefined,
          wouldReplay: undefined,
          mood: text.match(/(?:✨\s*Vibe:|mood:)\s*([^\n]+)/i)?.[1]?.trim(),
          createdAt: post.record.createdAt,
          postUri: `https://bsky.app/profile/${handle}/post/${post.uri.split('/').pop()}`,
          likeCount: post.likeCount || 0,
          repostCount: post.repostCount || 0,
          viewerLike: post.viewer?.like,
          viewerRepost: post.viewer?.repost
        };
      });

      entry = [...customLogs, ...feedLogs].find((item) => item.id === targetUri) || null;
      if (!entry) {
        error = 'Entry not found.';
      }
    } catch (err: any) {
      console.error('Failed to load entry:', err);
      error = err?.message || 'Failed to load entry.';
    } finally {
      isLoading = false;
    }
  }

  $effect(() => {
    if (initialData.initialEntry || initialData.initialError) {
      entry = initialData.initialEntry ?? null;
      profile = initialData.initialProfile ?? null;
      error = initialData.initialError ?? '';
      isLoading = false;
      return;
    }

    loadEntry();
  });
</script>

<svelte:head>
  <title>
    {entry?.game?.title ? `${entry.game.title} Log by @${handle}` : `Log Entry by @${handle}`} | skylog
  </title>
  <meta name="description" content="View this detailed gaming log entry by @{handle} on skylog." />
  <meta property="og:title" content={entry?.game?.title ? `${entry.game.title} Logged by @${handle}` : `Log Entry by @${handle}`} />
  <meta property="og:description" content={entry?.review ? `"${entry.review.slice(0, 150)}..."` : `View @${handle}'s status, ratings, and thoughts on skylog.`} />
  <meta property="og:type" content="website" />
</svelte:head>

<div class="entry-page">
{#if isLoading}
  <Skeletons routeId="/profile/[handle]/entry/[uri]" />
{:else if error || !entry}
  <div class="max-w-4xl mx-auto bg-[#201f1f] border border-[#262626] rounded-sm p-8 text-center space-y-3">
    <span class="material-symbols-outlined text-[24px] text-zinc-500">error</span>
    <p class="font-sans text-[14px] text-white">{error || 'Entry not found.'}</p>
    <a href="/profile/{handle}" class="font-mono text-[11px] uppercase tracking-widest text-[#f38020] hover:text-white">Back to profile</a>
  </div>
{:else}
  <div class="entry-content">
    <header class="entry-heading">
      <div>
        <a href="/profile/{encodeURIComponent(handle)}" class="profile-link">
          <span class="material-symbols-outlined" aria-hidden="true">arrow_back</span>
          @{handle}'s profile
        </a>
        <h1>A page from the playbook.</h1>
        <p>Games played. Time well spent. A gaming story on Skylog.</p>
      </div>
      <div class="entry-tools">
        <button onclick={copyAtUri} class="utility-button">
          <span class="material-symbols-outlined" aria-hidden="true">content_copy</span>
          Copy entry URI
        </button>
        {#if entry.postUri}
          <a
            href={entry.postUri}
            target="_blank"
            rel="noopener noreferrer"
            class="utility-button"
          >
            <span class="material-symbols-outlined" aria-hidden="true">share</span>
            Bluesky
          </a>
        {/if}
      </div>
    </header>

    <FeedItem
      uri={entry.id}
      cid={entry.cid}
      user={entry.user}
      game={entry.game}
      status={entry.status}
      rating={entry.rating}
      review={entry.review}
      spoiler={entry.spoiler}
      hoursPlayed={entry.hoursPlayed}
      platform={entry.platform}
      recommended={entry.recommended}
      difficulty={entry.difficulty}
      replayCount={entry.replayCount}
      wouldReplay={entry.wouldReplay}
      mood={entry.mood}
      createdAt={entry.createdAt}
      postUri={entry.postUri}
      likeCount={entry.likeCount}
      repostCount={entry.repostCount}
      viewerLike={entry.viewerLike}
      viewerRepost={entry.viewerRepost}
    />

    <section class="skylog-invitation" aria-labelledby="skylog-invitation-title">
      <div class="invitation-copy">
        <span class="invitation-eyebrow">YOUR GAMES. YOUR STORY.</span>
        <h2 id="skylog-invitation-title">Make room for your next adventure.</h2>
        <p>Track what you play, find your next favourite, and share the moments worth remembering. Your gaming life has a home on Skylog.</p>
      </div>
      <nav class="invitation-actions" aria-label="Discover Skylog">
        <a href="/" class="home-cta">
          <span class="material-symbols-outlined" aria-hidden="true">home</span>
          Go to Skylog home
          <span class="material-symbols-outlined" aria-hidden="true">arrow_forward</span>
        </a>
        <a href="/about" class="about-cta">
          <span class="material-symbols-outlined" aria-hidden="true">auto_awesome</span>
          What makes Skylog different?
        </a>
      </nav>
    </section>

    <details class="record-details">
      <summary>On the open web <span>View AT Protocol record</span></summary>
      <code>{targetUri}</code>
    </details>
  </div>
{/if}
</div>

<style>
  .entry-page { padding-top: 2rem; padding-bottom: 2rem; }
  .entry-content { max-width: 64rem; margin-inline: auto; display: grid; gap: 1.5rem; min-width: 0; }
  .entry-heading { display: flex; align-items: center; justify-content: space-between; gap: 1.25rem; padding-bottom: .25rem; }
  .profile-link { display: inline-flex; align-items: center; gap: .4rem; color: var(--color-text-secondary); font-size: .8125rem; overflow-wrap: anywhere; }
  .profile-link:hover { color: var(--color-text-primary); }
  .entry-heading h1 { margin-top: .65rem; font-size: clamp(1.5rem, 3vw, 2rem); font-weight: 750; letter-spacing: -.045em; line-height: 1.2; }
  .entry-heading p { margin-top: .5rem; font-size: .875rem; color: var(--color-text-secondary); }
  .entry-tools { display: flex; flex-wrap: wrap; gap: .5rem; flex-shrink: 0; }
  .utility-button { display: inline-flex; align-items: center; justify-content: center; gap: .5rem; min-height: 44px; padding: .65rem .875rem; border: 1px solid var(--color-border); border-radius: .75rem; background: var(--color-base-surface); color: var(--color-text-secondary); font-size: .8125rem; font-weight: 550; cursor: pointer; }
  .utility-button:hover { color: var(--color-text-primary); border-color: var(--color-border-strong); }
  .material-symbols-outlined { font-size: 20px; flex-shrink: 0; }
  .skylog-invitation { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 2rem; padding: 2rem; border: 1px solid #d8def7; border-radius: 1.5rem; background: linear-gradient(120deg, #edf1ff, #f8f9ff 65%, #f0edff); }
  .invitation-eyebrow { color: #354dac; font-size: .625rem; letter-spacing: .18em; font-weight: 750; }
  .invitation-copy h2 { margin-top: .5rem; color: #17234c; font-size: clamp(1.25rem, 2.5vw, 1.5rem); font-weight: 750; letter-spacing: -.035em; line-height: 1.25; }
  .invitation-copy p { max-width: 34rem; margin-top: .65rem; color: #536080; font-size: .875rem; line-height: 1.7; }
  .invitation-actions { display: flex; flex-direction: column; gap: .75rem; }
  .home-cta, .about-cta { display: inline-flex; align-items: center; justify-content: center; gap: .625rem; min-height: 48px; padding: .8rem 1.125rem; border-radius: .875rem; font-size: .8125rem; font-weight: 650; transition: background-color 150ms, box-shadow 150ms; }
  .home-cta { background: #243db5; color: #fff; box-shadow: 0 4px 12px #243db526; }
  .home-cta:hover { background: #1b2e8c; box-shadow: 0 6px 16px #243db533; }
  .about-cta { background: #ffffffb3; color: #283c89; border: 1px solid #cbd3f0; }
  .about-cta:hover { background: #fff; border-color: #9cabe0; }
  a:focus-visible, button:focus-visible, summary:focus-visible { outline: 3px solid #5672dc; outline-offset: 4px; }
  .record-details { color: var(--color-text-secondary); font-size: .75rem; padding: .25rem .5rem; }
  .record-details summary { cursor: pointer; min-height: 44px; padding-block: .75rem; }
  .record-details summary span { margin-left: .5rem; color: var(--color-text-tertiary); }
  .record-details code { display: block; overflow-wrap: anywhere; padding: .75rem; background: var(--color-base-surface); border: 1px solid var(--color-border); border-radius: .75rem; }
  @media (max-width: 767px) {
    .entry-page { padding-top: 1.5rem; }
    .entry-heading { flex-direction: column; align-items: flex-start; }
    .skylog-invitation { grid-template-columns: minmax(0, 1fr); gap: 1.25rem; padding: 1.5rem; }
    .invitation-actions { width: 100%; }
    .record-details summary span { display: block; margin-left: 1rem; }
  }
</style>
