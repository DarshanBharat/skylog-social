<script lang="ts">
  import RatingStars from './RatingStars.svelte';
  import { auth } from '$lib/atproto/auth.svelte';
  import { toast } from '$lib/toast.svelte';
  import { resolveAvatar } from '$lib/avatar';
  import { isPrimaryAdminHandle } from '$lib/admin';
  import { getGameHref } from '$lib/games';
  import ReportModal from './ReportModal.svelte';
  import { deleteManagedGameLog } from '$lib/atproto/managedRecords';

  interface User {
    handle: string;
    displayName?: string;
    avatar?: string;
  }

  interface Game {
    id: string;
    slug?: string;
    title: string;
    coverUrl?: string;
  }

  interface Props {
    uri: string;
    cid: string;
    user: User;
    game: Game;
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
    postUri?: string;
    likeCount?: number;
    repostCount?: number;
    viewerLike?: string;
    viewerRepost?: string;
    onEdit?: (uri: string) => void;
    onDelete?: (uri: string) => void | (() => void);
    onAdminDelete?: (uri: string) => void | (() => void);
  }

  let { 
    uri,
    cid,
    user, 
    game, 
    status, 
    rating = 0, 
    review = '', 
    spoiler = false,
    hoursPlayed,
    platform,
    recommended,
    difficulty,
    replayCount,
    wouldReplay,
    mood,
    createdAt, 
    postUri,
    likeCount = 0,
    repostCount = 0,
    viewerLike,
    viewerRepost,
    onEdit,
    onDelete,
    onAdminDelete
  }: Props = $props();
  const displayAvatar = $derived(resolveAvatar(user.avatar, user.displayName, user.handle));
  const detailHref = $derived(`/profile/${user.handle}/entry/${encodeURIComponent(uri)}`);

  function cleanReviewText(text: string): string {
    if (!text) return '';
    
    // Try to match text inside quotes
    const quotesMatch = text.match(/"([^"]+)"/);
    if (quotesMatch && quotesMatch[1].trim()) {
      let cleaned = quotesMatch[1].trim();
      cleaned = cleaned.replace(/#\w+/g, '').trim();
      if (cleaned) return cleaned;
    }
    
    // Fallback: strip headers/footers
    let cleaned = text;
    cleaned = cleaned.replace(/(?:🎮|🏆|❌|📥|💜)\s*(?:Playing|Completed|Dropped|Added to Backlog|Added to Wishlist|Logged):[^\n]*/gi, '');
    cleaned = cleaned.replace(/(?:⏱️|playtime:|played:)[^\n]*/gi, '');
    cleaned = cleaned.replace(/(?:🎮\s*Platform:|platform:)[^\n]*/gi, '');
    cleaned = cleaned.replace(/(?:⚔️\s*Difficulty:|difficulty:)[^\n]*/gi, '');
    cleaned = cleaned.replace(/(?:✨\s*Vibe:|mood:)[^\n]*/gi, '');
    cleaned = cleaned.replace(/(?:🔄\s*Replayed:|replays:)[^\n]*/gi, '');
    cleaned = cleaned.replace(/(?:👍\s*Recommended:|recommended:)[^\n]*/gi, '');
    cleaned = cleaned.replace(/(?:🔁\s*Would Replay:|would replay:)[^\n]*/gi, '');
    cleaned = cleaned.replace(/#\w+/g, '');
    cleaned = cleaned.replace(/^["'\s]+|["'\s]+$/g, '').trim();
    
    return cleaned;
  }

  const statusLabel = {
    playing: 'Playing',
    completed: 'Completed',
    dropped: 'Dropped',
    backlog: 'Backlog',
    wishlist: 'Wishlist'
  };

  const statusClass = {
    playing: 'bg-amber-500/10 text-amber-300 border-amber-500/25',
    completed: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/25',
    dropped: 'bg-rose-500/10 text-rose-300 border-rose-500/25',
    backlog: 'bg-sky-500/10 text-sky-300 border-sky-500/25',
    wishlist: 'bg-purple-500/10 text-purple-300 border-purple-500/25'
  };

  // Local state for optimistic social updates
  // svelte-ignore state_referenced_locally
  let currentViewerLike = $state(viewerLike);
  // svelte-ignore state_referenced_locally
  let currentLikeCount = $state(likeCount);
  // svelte-ignore state_referenced_locally
  let currentViewerRepost = $state(viewerRepost);
  // svelte-ignore state_referenced_locally
  let currentRepostCount = $state(repostCount);

  let isLiking = $state(false);
  let isReposting = $state(false);

  // Sync props to state
  $effect(() => {
    currentViewerLike = viewerLike;
  });
  $effect(() => {
    currentLikeCount = likeCount;
  });
  $effect(() => {
    currentViewerRepost = viewerRepost;
  });
  $effect(() => {
    currentRepostCount = repostCount;
  });

  let isSpoilerRevealed = $state(false);
  let isReportModalOpen = $state(false);
  const cleanedReview = $derived(cleanReviewText(review));

  function formatTime(dateStr: string) {
    try {
      const d = new Date(dateStr);
      const now = new Date();
      const diffMs = now.getTime() - d.getTime();
      const diffHrs = Math.floor(diffMs / (1000 * 60 * 60));
      
      if (diffHrs < 1) {
        const mins = Math.floor(diffMs / (1000 * 60));
        return mins <= 1 ? 'Just now' : `${mins} minutes ago`;
      }
      if (diffHrs < 24) {
        return `${diffHrs} ${diffHrs === 1 ? 'hour' : 'hours'} ago`;
      }
      return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
    } catch {
      return 'Recently';
    }
  }

  // Parse @handle mentions and return segmented parts
  function parseMentions(text: string) {
    if (!text) return [];
    const regex = /@([a-zA-Z0-9-]{1,63}(?:\.[a-zA-Z0-9-]{1,63})+)/g;
    const segments: Array<{ text: string; isMention: boolean; handle?: string }> = [];
    let lastIndex = 0;
    let match;
    
    while ((match = regex.exec(text)) !== null) {
      const matchIndex = match.index;
      const matchText = match[0];
      const handle = match[1];
      
      if (matchIndex > lastIndex) {
        segments.push({
          text: text.substring(lastIndex, matchIndex),
          isMention: false
        });
      }
      
      segments.push({
        text: matchText,
        isMention: true,
        handle: handle
      });
      
      lastIndex = regex.lastIndex;
    }
    
    if (lastIndex < text.length) {
      segments.push({
        text: text.substring(lastIndex),
        isMention: false
      });
    }
    
    return segments;
  }

  async function toggleLike(e: MouseEvent) {
    e.preventDefault();
    e.stopPropagation();

    if (!auth.user) {
      toast.show("Please sign in to like posts!", "info");
      return;
    }
    if (!auth.user.authenticated) {
      toast.show("Read-only mode. Continue with Bluesky to like posts.", "info");
      return;
    }
    if (!uri || !cid || !uri.startsWith('at://')) {
      toast.show("Cannot like a local or unshared post.", "info");
      return;
    }

    if (isLiking) return;
    isLiking = true;

    // Save state for rollback
    const prevLike = currentViewerLike;
    const prevCount = currentLikeCount;

    // Optimistic Update
    if (prevLike) {
      currentViewerLike = undefined;
      currentLikeCount = Math.max(0, currentLikeCount - 1);
    } else {
      currentViewerLike = 'temp-like-uri';
      currentLikeCount += 1;
    }

    try {
      if (prevLike) {
        await auth.agent.deleteLike(prevLike);
        currentViewerLike = undefined;
      } else {
        const res = await auth.agent.like(uri, cid);
        currentViewerLike = res.uri;
      }
    } catch (err: any) {
      console.error("Failed to toggle like:", err);
      // Rollback
      currentViewerLike = prevLike;
      currentLikeCount = prevCount;
      toast.show(`Failed to like: ${err.message || err}`, "error");
    } finally {
      isLiking = false;
    }
  }

  async function toggleRepost(e: MouseEvent) {
    e.preventDefault();
    e.stopPropagation();

    if (!auth.user) {
      toast.show("Please sign in to repost!", "info");
      return;
    }
    if (!auth.user.authenticated) {
      toast.show("Read-only mode. Continue with Bluesky to repost.", "info");
      return;
    }
    if (!uri || !cid || !uri.startsWith('at://')) {
      toast.show("Cannot repost a local or unshared post.", "info");
      return;
    }

    if (isReposting) return;
    isReposting = true;

    // Save state for rollback
    const prevRepost = currentViewerRepost;
    const prevCount = currentRepostCount;

    // Optimistic Update
    if (prevRepost) {
      currentViewerRepost = undefined;
      currentRepostCount = Math.max(0, currentRepostCount - 1);
    } else {
      currentViewerRepost = 'temp-repost-uri';
      currentRepostCount += 1;
    }

    try {
      if (prevRepost) {
        await auth.agent.deleteRepost(prevRepost);
        currentViewerRepost = undefined;
      } else {
        const res = await auth.agent.repost(uri, cid);
        currentViewerRepost = res.uri;
      }
    } catch (err: any) {
      console.error("Failed to toggle repost:", err);
      // Rollback
      currentViewerRepost = prevRepost;
      currentRepostCount = prevCount;
      toast.show(`Failed to repost: ${err.message || err}`, "error");
    } finally {
      isReposting = false;
    }
  }

  let isDeleting = $state(false);
  let showDeleteConfirm = $state(false);
  let isAdminRemoving = $state(false);

  async function deletePost(e: MouseEvent) {
    e.preventDefault();
    e.stopPropagation();

    if (!auth.user || !auth.user.authenticated) {
      toast.show("Please sign in to delete posts!", "info");
      return;
    }

    const userDid = auth.user.did;

    showDeleteConfirm = false;

    isDeleting = true;
    let revert: any = undefined;
    try {
      if (!uri.startsWith('at://')) {
        // Local only deletion fallback
        onDelete?.(uri);
        toast.show("Deleted local log.", "success");
        return;
      }

      // Temporarily bypass optimistic trigger here
      // revert = onDelete?.(uri);

      await deleteManagedGameLog(uri, { postUri });

      // Trigger UI callback after network requests
      revert = onDelete?.(uri);

      toast.show(`Successfully deleted "${game.title}" log!`, "success");
    } catch (err: any) {
      console.error("Failed to delete record:", err);
      // Revert optimistic deletion if possible
      if (typeof revert === 'function') {
        revert();
      }
      toast.show(`Failed to delete: ${err.message || err}`, "error");
    } finally {
      isDeleting = false;
    }
  }

  async function adminDeletePost(e: MouseEvent) {
    e.preventDefault();
    e.stopPropagation();

    if (!isPrimaryAdminHandle(auth.user?.handle)) {
      toast.show('Only the primary admin can remove posts.', 'error');
      return;
    }

    isAdminRemoving = true;
    let revert: any = undefined;
    // Optimistically trigger admin delete UI callback
    revert = onAdminDelete?.(uri);

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json'
      };
      if (auth.accessToken) headers.Authorization = `Bearer ${auth.accessToken}`;

      const res = await fetch('/api/admin/records', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          uri,
          note: `Removed from feed by @${auth.user?.handle || 'admin'}`
        })
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Failed to remove post');
      }

      const path = data.deletionPath || 'LOCAL_VISIBILITY_SUPPRESSION';
      toast.show(path === 'REMOTE_RECORD_DELETION' ? 'ATProto record deleted.' : 'Post removed from skylog.', 'success');
    } catch (err: any) {
      // Revert optimistic delete if possible
      if (typeof revert === 'function') {
        revert();
      }
      toast.show(err?.message || 'Failed to remove post', 'error');
    } finally {
      isAdminRemoving = false;
    }
  }
</script>

<article class="flex flex-row gap-4 sm:gap-6 rounded-[1.25rem] p-4 sm:p-6 mb-4 group transition-all" style="background: var(--color-base-surface); border: 1px solid var(--color-border); box-shadow: var(--shadow-sm);">
  <!-- Game Poster (Left) -->
  <div class="w-[4.5rem] sm:w-[6.5rem] flex-shrink-0">
    <a href={getGameHref(game)} class="block w-full poster-aspect relative rounded-xl overflow-hidden transition-all duration-300 group-hover:opacity-95" style="background: var(--color-base-raised); border: 1px solid var(--color-border); box-shadow: var(--shadow-xs);">
      {#if game.coverUrl && game.coverUrl.startsWith('http')}
        <img
          src={game.coverUrl}
          alt={game.title}
          class="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
        />
      {:else}
        <div class="w-full h-full flex flex-col items-center justify-center p-2 text-center" style="background: var(--color-base-raised);">
          <span class="material-symbols-outlined text-[24px] mb-1" style="color: var(--color-text-tertiary);">image</span>
          <span class="text-[9px] leading-tight line-clamp-3" style="color: var(--color-text-tertiary); font-family: var(--font-mono);">{game.title}</span>
        </div>
      {/if}
    </a>
  </div>

  <!-- Review Content (Right) -->
  <div class="flex-grow flex flex-col justify-between min-w-0 py-1">
    <div>
      <!-- Header Row: Avatar + Name + Status badge -->
      <div class="flex items-start sm:items-center justify-between gap-2 mb-3 flex-col sm:flex-row">
        <div class="flex items-center gap-3">
          {#if displayAvatar}
            <img
              src={displayAvatar}
              alt={user.handle}
              class="w-8 h-8 sm:w-9 sm:h-9 rounded-full object-cover flex-shrink-0"
              style="box-shadow: 0 0 0 1px var(--color-border);"
            />
          {:else}
            <div class="w-8 h-8 sm:w-9 sm:h-9 rounded-full flex-shrink-0 flex items-center justify-center text-[12px] font-bold" style="background: var(--color-base-raised); border: 1px solid var(--color-border); color: var(--color-text-secondary);">
              {(user.displayName || user.handle)[0].toUpperCase()}
            </div>
          {/if}
          <div class="flex items-baseline gap-1.5 flex-wrap min-w-0">
            <a href="/profile/{user.handle}" class="text-[13.5px] sm:text-[14.5px] font-bold transition-colors hover:underline tracking-tight" style="color: var(--color-text-primary);">
              {user.displayName || user.handle}
            </a>
            {#if user.displayName && user.displayName !== user.handle}
              <span class="text-[11px] sm:text-[12px] font-medium" style="color: var(--color-text-tertiary);">@{user.handle}</span>
            {/if}
          </div>
        </div>
        <span class="text-[10px] sm:text-[11px] font-bold px-2.5 py-0.5 sm:px-3 sm:py-1 rounded-full flex-shrink-0 uppercase tracking-wider"
          style="{status === 'playing' ? 'background: rgba(245,158,11,0.12); color: #b45309; border: 1px solid rgba(245,158,11,0.2);' : status === 'completed' ? 'background: rgba(16,185,129,0.12); color: #047857; border: 1px solid rgba(16,185,129,0.2);' : status === 'dropped' ? 'background: rgba(239,68,68,0.12); color: #b91c1c; border: 1px solid rgba(239,68,68,0.2);' : status === 'backlog' ? 'background: rgba(59,130,246,0.12); color: #1d4ed8; border: 1px solid rgba(59,130,246,0.2);' : 'background: rgba(139,92,246,0.12); color: #6d28d9; border: 1px solid rgba(139,92,246,0.2);'}"
        >
          {statusLabel[status]}
        </span>
      </div>

      <!-- Game Title -->
      <h3 class="mb-2">
        <a href={getGameHref(game)} class="text-[15px] sm:text-[16px] font-bold transition-colors hover:underline tracking-tight leading-tight" style="color: var(--color-text-primary);">
          {game.title}
        </a>
      </h3>

      <!-- Meta chips: stars, playtime, platform, etc. -->
      <div class="flex items-center gap-2 flex-wrap pb-1.5 mb-2.5">
        {#if rating > 0}
          <div class="flex items-center gap-0.5 mr-1 shrink-0" style="color: #f59e0b;">
            <RatingStars rating={rating} size="sm" />
          </div>
        {/if}
        {#if hoursPlayed}
          <span class="px-2 py-0.5 rounded-md text-[11px] font-medium shrink-0 flex items-center gap-1" style="background: var(--color-base-raised); border: 1px solid var(--color-border); color: var(--color-text-secondary);">
            <span class="material-symbols-outlined text-[13px]" style="color: #f59e0b;">schedule</span>
            {hoursPlayed}h
          </span>
        {/if}
        {#if platform}
          <span class="px-2 py-0.5 rounded-md text-[11px] font-medium shrink-0 flex items-center gap-1 max-w-[120px] sm:max-w-none overflow-hidden text-ellipsis whitespace-nowrap" style="background: var(--color-base-raised); border: 1px solid var(--color-border); color: var(--color-text-secondary);" title={platform}>
            <span class="material-symbols-outlined text-[13px]" style="color: var(--color-accent);">sports_esports</span>
            <span class="truncate">{platform}</span>
          </span>
        {/if}
        {#if recommended !== undefined && recommended !== null}
          <span class="px-2 py-0.5 rounded-md text-[11px] font-medium shrink-0 flex items-center gap-1" style="background: var(--color-base-raised); border: 1px solid var(--color-border); color: var(--color-text-secondary);">
            <span class="material-symbols-outlined text-[13px]" style="color: {recommended ? '#10b981' : '#ef4444'};">
              {recommended ? 'thumb_up' : 'thumb_down'}
            </span>
            {recommended ? 'Recommended' : 'Not Rec.'}
          </span>
        {/if}
        {#if difficulty}
          <span class="px-2 py-0.5 rounded-md text-[11px] font-medium shrink-0 flex items-center gap-1 max-w-[100px] sm:max-w-none overflow-hidden text-ellipsis whitespace-nowrap" style="background: var(--color-base-raised); border: 1px solid var(--color-border); color: var(--color-text-secondary);" title={difficulty}>
            <span class="material-symbols-outlined text-[13px]" style="color: #f59e0b;">speed</span>
            <span class="truncate">{difficulty}</span>
          </span>
        {/if}
        {#if replayCount && replayCount > 0}
          <span class="px-2 py-0.5 rounded-md text-[11px] font-medium shrink-0 flex items-center gap-1" style="background: var(--color-base-raised); border: 1px solid var(--color-border); color: var(--color-text-secondary);">
            <span class="material-symbols-outlined text-[13px]" style="color: #10b981;">replay</span>
            ×{replayCount}
          </span>
        {/if}
      </div>

      <!-- Review body -->
      {#if review}
        {#if spoiler}
          <div class="mt-3">
            {#if isSpoilerRevealed}
              <p class="text-[14.5px] leading-relaxed max-w-3xl" style="color: var(--color-text-primary);">
                {#each parseMentions(cleanedReview) as segment}{#if segment.isMention}<a href="/profile/{segment.handle}" class="font-semibold hover:underline" style="color: var(--color-accent);" onclick={(e) => e.stopPropagation()}>{segment.text}</a>{:else}{segment.text}{/if}{/each}
              </p>
              <button
                type="button"
                onclick={() => isSpoilerRevealed = false}
                class="text-[12px] font-semibold mt-2.5 transition-colors hover:underline"
                style="color: var(--color-text-tertiary);"
              >
                Hide Spoiler
              </button>
            {:else}
              <div class="rounded-xl p-4 flex flex-col items-start gap-3 max-w-lg" style="background: rgba(245,158,11,0.06); border: 1px solid rgba(245,158,11,0.2);">
                <span class="text-[12px] font-bold flex items-center gap-1.5" style="color: #b45309;">
                  <span class="material-symbols-outlined text-[16px]">warning</span>
                  Review contains spoilers
                </span>
                <button
                  type="button"
                  onclick={() => isSpoilerRevealed = true}
                  class="px-4 py-2 text-[12.5px] font-bold rounded-lg transition-all"
                  style="background: var(--color-base-surface); border: 1px solid var(--color-border); color: var(--color-text-primary); box-shadow: var(--shadow-xs);"
                >
                  Show Review
                </button>
              </div>
            {/if}
          </div>
        {:else}
          <p class="text-[14.5px] leading-relaxed max-w-3xl mt-1" style="color: var(--color-text-primary);">
            {#each parseMentions(cleanedReview) as segment}{#if segment.isMention}<a href="/profile/{segment.handle}" class="font-semibold hover:underline" style="color: var(--color-accent);" onclick={(e) => e.stopPropagation()}>{segment.text}</a>{:else}{segment.text}{/if}{/each}
          </p>
        {/if}
      {/if}
    </div>

    <!-- Actions & Timestamp Footer -->
    <div class="mt-3.5 flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-[12px]" style="color: var(--color-text-tertiary);">
      <span>{formatTime(createdAt)}</span>
      <span class="w-1 h-1 rounded-full" style="background: var(--color-border-strong);"></span>

      <a
        href={detailHref}
        data-sveltekit-preload-data="hover"
        class="transition-colors flex items-center gap-1"
        style="color: var(--color-text-tertiary);"
      >
        <span class="material-symbols-outlined text-[13px]">sports_esports</span>
        Skylog
      </a>

      {#if postUri}
        <span class="w-1 h-1 rounded-full" style="background: var(--color-border-strong);"></span>
        <a
          href={postUri}
          target="_blank"
          rel="noopener noreferrer"
          class="transition-colors flex items-center gap-1"
          style="color: var(--color-text-tertiary);"
        >
          <span class="material-symbols-outlined text-[13px]">link</span>
          Bluesky
        </a>
      {/if}

      <!-- Like Button -->
      {#if uri && uri.startsWith('at://')}
        <span class="w-1 h-1 rounded-full" style="background: var(--color-border-strong);"></span>
        <button
          onclick={toggleLike}
          disabled={isLiking}
          class="flex items-center gap-1 transition-colors focus:outline-none disabled:opacity-50"
          style="color: {currentViewerLike ? '#c13b3b' : 'var(--color-text-tertiary)'}; font-weight: {currentViewerLike ? '600' : '400'};"
          aria-label="Like post"
        >
          <span class="material-symbols-outlined text-[13px]" style="font-variation-settings: 'FILL' {currentViewerLike ? '1' : '0'};">favorite</span>
          <span>{currentLikeCount}</span>
        </button>

        <!-- Repost Button -->
        <span class="w-1 h-1 rounded-full" style="background: var(--color-border-strong);"></span>
        <button
          onclick={toggleRepost}
          disabled={isReposting}
          class="flex items-center gap-1 transition-colors focus:outline-none disabled:opacity-50"
          style="color: {currentViewerRepost ? '#16a34a' : 'var(--color-text-tertiary)'}; font-weight: {currentViewerRepost ? '600' : '400'};"
          aria-label="Repost"
        >
          <span class="material-symbols-outlined text-[13px]" style="font-variation-settings: 'FILL' {currentViewerRepost ? '1' : '0'};">repeat</span>
          <span>{currentRepostCount}</span>
        </button>
      {:else}
        {#if currentLikeCount > 0}
          <span class="w-1 h-1 rounded-full" style="background: var(--color-border-strong);"></span>
          <span class="flex items-center gap-1" style="color: {currentViewerLike ? '#c13b3b' : 'var(--color-text-tertiary)'};">
            <span class="material-symbols-outlined text-[12px]" style="font-variation-settings: 'FILL' 1;">favorite</span>
            {currentLikeCount}
          </span>
        {/if}
      {/if}

      {#if auth.user && auth.user.authenticated && String(auth.user.handle || '').toLowerCase() === String(user.handle || '').toLowerCase()}
        <span class="w-1 h-1 rounded-full" style="background: var(--color-border-strong);"></span>
        {#if onEdit && !showDeleteConfirm}
          <button
            onclick={() => onEdit?.(uri)}
            class="flex items-center gap-1 transition-colors focus:outline-none"
            style="color: var(--color-text-tertiary);"
            aria-label="Edit post"
          >
            <span class="material-symbols-outlined text-[13px]">edit</span>
            <span>Edit</span>
          </button>
          <span class="w-1 h-1 rounded-full" style="background: var(--color-border-strong);"></span>
        {/if}
        {#if showDeleteConfirm}
          <span class="flex items-center gap-1 text-[12px]">
            <span style="color: #c13b3b;">Confirm?</span>
            <button onclick={deletePost} disabled={isDeleting} class="focus:outline-none" style="color: #c13b3b;">Yes</button>
            <span style="color: var(--color-border-strong);">|</span>
            <button onclick={() => showDeleteConfirm = false} class="focus:outline-none" style="color: var(--color-text-tertiary);">No</button>
          </span>
        {:else}
          <button
            onclick={() => showDeleteConfirm = true}
            disabled={isDeleting}
            class="flex items-center gap-1 transition-colors focus:outline-none disabled:opacity-50"
            style="color: var(--color-text-tertiary);"
            aria-label="Delete post"
          >
            <span class="material-symbols-outlined text-[13px]">delete</span>
            <span>Delete</span>
          </button>
        {/if}
      {/if}

      {#if isPrimaryAdminHandle(auth.user?.handle) && String(auth.user?.handle || '').toLowerCase() !== String(user.handle || '').toLowerCase()}
        <span class="w-1 h-1 rounded-full" style="background: var(--color-border-strong);"></span>
        <button
          onclick={adminDeletePost}
          disabled={isAdminRemoving}
          class="flex items-center gap-1 transition-colors focus:outline-none disabled:opacity-50"
          style="color: var(--color-text-tertiary);"
          aria-label="Admin delete post"
        >
          <span class="material-symbols-outlined text-[13px]">gpp_bad</span>
          <span>{isAdminRemoving ? 'Removing' : 'Admin Delete'}</span>
        </button>
      {/if}

      {#if !auth.user || String(auth.user.handle || '').toLowerCase() !== String(user.handle || '').toLowerCase()}
        <span class="w-1 h-1 rounded-full" style="background: var(--color-border-strong);"></span>
        <button
          onclick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (!auth.user) {
              toast.show('Please sign in to report posts.', 'info');
              return;
            }
            isReportModalOpen = true;
          }}
          class="flex items-center gap-1 transition-colors focus:outline-none"
          style="color: var(--color-text-tertiary);"
          aria-label="Report post"
        >
          <span class="material-symbols-outlined text-[13px]">flag</span>
          <span>Report</span>
        </button>
      {/if}
    </div>
  </div>
</article>

<ReportModal
  bind:isOpen={isReportModalOpen}
  subjectType={uri.includes('social.skylog.review') ? 'review' : 'game_log'}
  subjectId={uri}
  reportedUserDid={uri.startsWith('at://') ? uri.replace('at://', '').split('/')[0] : undefined}
  onClose={() => isReportModalOpen = false}
/>

