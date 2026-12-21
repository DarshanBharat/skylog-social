<script lang="ts">
  import { fade, fly, slide } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import RatingStars from './RatingStars.svelte';

  interface GameData {
    id: string;
    title: string;
    coverUrl?: string;
    platforms?: string[];
  }

  interface LogFormData {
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
  }

  interface Props {
    isOpen: boolean;
    game: GameData | null;
    mode?: 'create' | 'edit';
    initialData?: Partial<LogFormData> | null;
    onClose: () => void;
    onSave: (data: LogFormData) => Promise<void>;
  }

  let { isOpen = $bindable(false), game, mode = 'create', initialData = null, onClose, onSave }: Props = $props();

  let status = $state<'playing' | 'completed' | 'dropped' | 'backlog' | 'wishlist'>('completed');
  let rating = $state<number>(0);
  let review = $state<string>('');
  let spoiler = $state<boolean>(false);
  let recommended = $state<boolean | null>(null);
  let difficulty = $state<string>('');
  let replayCount = $state<number | null>(null);
  let wouldReplay = $state<boolean | null>(null);
  let mood = $state<string>('');
  let startDate = $state<string>('');
  let endDate = $state<string>('');
  let completionDate = $state<string>('');
  let hoursPlayed = $state<number | null>(null);
  let platform = $state<string>('');
  let shareToBluesky = $state<boolean>(false);
  let isSaving = $state<boolean>(false);
  let showShareInfo = $state(false);

  // Initialize completion date to today when status changes to completed
  $effect(() => {
    if (status === 'completed') {
      if (!endDate) {
        endDate = new Date().toISOString().split('T')[0];
      }
      completionDate = endDate;
    }
  });

  $effect(() => {
    if (status === 'wishlist') {
      hoursPlayed = null;
    }
  });

  // Restore draft when game changes or modal opens
  $effect(() => {
    if (game && isOpen) {
      if (mode === 'edit' && initialData) {
        status = initialData.status || 'completed';
        rating = initialData.rating || 0;
        review = initialData.review || '';
        spoiler = initialData.spoiler || false;
        recommended = initialData.recommended ?? null;
        difficulty = initialData.difficulty || '';
        replayCount = initialData.replayCount || null;
        wouldReplay = initialData.wouldReplay ?? null;
        mood = initialData.mood || '';
        startDate = initialData.startDate || '';
        endDate = initialData.endDate || initialData.completionDate || new Date().toISOString().split('T')[0];
        completionDate = initialData.completionDate || endDate;
        hoursPlayed = initialData.hoursPlayed || null;
        platform = initialData.platform || '';
        shareToBluesky = false;
        return;
      }

      const draftKey = `skylog_draft_${game.id}`;
      const savedDraft = localStorage.getItem(draftKey);
      if (savedDraft) {
        try {
          const parsed = JSON.parse(savedDraft);
          status = parsed.status || 'completed';
          rating = parsed.rating || 0;
          review = parsed.review || '';
          spoiler = parsed.spoiler || false;
          recommended = parsed.recommended ?? null;
          difficulty = parsed.difficulty || '';
          replayCount = null;
          wouldReplay = parsed.wouldReplay ?? null;
          mood = parsed.mood || '';
          startDate = parsed.startDate || '';
          endDate = parsed.endDate || parsed.completionDate || new Date().toISOString().split('T')[0];
          completionDate = parsed.completionDate || endDate;
          hoursPlayed = parsed.hoursPlayed || null;
          platform = parsed.platform || '';
          shareToBluesky = false;
          return;
        } catch (e) {
          console.warn('Failed to parse draft:', e);
        }
      }

      // Default reset if no draft
      status = 'completed';
      rating = 0;
      review = '';
      spoiler = false;
      recommended = null;
      difficulty = '';
      replayCount = null;
      wouldReplay = null;
      mood = '';
      startDate = '';
      endDate = new Date().toISOString().split('T')[0];
      completionDate = endDate;
      hoursPlayed = null;
      platform = '';
      shareToBluesky = false;
    }
  });

  // Save draft dynamically as user types/updates fields
  $effect(() => {
    if (game && isOpen && mode === 'create') {
      const draftKey = `skylog_draft_${game.id}`;
      const draft = {
        status,
        rating,
        review,
        spoiler,
        recommended,
        difficulty,
        wouldReplay,
        mood,
        startDate,
        endDate,
        completionDate,
        hoursPlayed,
        platform,
        shareToBluesky
      };
      localStorage.setItem(draftKey, JSON.stringify(draft));
    }
  });

  async function handleSave() {
    if (!game || isSaving) return;
    // The parent may close the modal and clear its game while saving.
    const draftKey = mode === 'create' ? `skylog_draft_${game.id}` : null;
    isSaving = true;
    try {
      await onSave({
        status,
        rating,
        review,
        spoiler,
        recommended,
        difficulty,
        replayCount: null,
        wouldReplay,
        mood,
        startDate: status === 'completed' ? (startDate || null) : null,
        endDate: status === 'completed' ? (endDate || null) : null,
        completionDate: status === 'completed' ? (endDate || completionDate || null) : null,
        hoursPlayed: status === 'wishlist' ? null : (hoursPlayed !== null && hoursPlayed !== undefined && (hoursPlayed as any) !== '') ? Math.max(0, Number(hoursPlayed)) : null,
        shareToBluesky,
        platform
      });
      if (draftKey) {
        localStorage.removeItem(draftKey);
      }
      isOpen = false;
    } catch (err) {
      console.error(err);
    } finally {
      isSaving = false;
    }
  }
</script>

{#if isOpen && game}
  <div
    class="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6"
    style="background: rgba(26,24,22,0.4); backdrop-filter: blur(12px);"
    transition:fade={{ duration: 250, easing: cubicOut }}
    onclick={onClose}
    onkeydown={(e) => { if (e.key === 'Escape') onClose(); }}
    role="button"
    tabindex="-1"
    aria-label="Close modal"
  >
    <div
      class="relative w-full max-w-lg max-h-[calc(100svh-2rem)] rounded-2xl flex flex-col overflow-hidden"
      style="background: var(--color-base-surface); border: 1px solid var(--color-border); box-shadow: var(--shadow-xl);"
      transition:fly={{ y: 30, duration: 400, opacity: 0, easing: cubicOut }}
      onclick={(e) => e.stopPropagation()}
      onkeydown={(e) => e.stopPropagation()}
      role="dialog"
      aria-modal="true"
      tabindex="-1"
    >
      <!-- Header -->
      <div class="flex items-center justify-between px-5 py-4" style="border-bottom: 1px solid var(--color-border); background: var(--color-base-surface);">
        <div class="flex items-center gap-3.5 min-w-0">
          {#if game.coverUrl}
            <img
              src={game.coverUrl}
              alt={game.title}
              class="w-10 h-14 rounded-[0.4rem] object-cover flex-shrink-0"
              style="box-shadow: var(--shadow-xs); border: 1px solid var(--color-border);"
            />
          {/if}
          <div class="min-w-0">
            <h2 class="text-[16px] font-bold truncate leading-tight tracking-[-0.01em]" style="color: var(--color-text-primary);">{game.title}</h2>
            <p class="text-[12px] mt-0.5" style="color: var(--color-text-tertiary);">{mode === 'edit' ? 'Edit Log' : 'New Log'}</p>
          </div>
        </div>
        <button
          onclick={onClose}
          class="flex h-9 w-9 items-center justify-center rounded-full transition-colors focus:outline-none"
          style="color: var(--color-text-secondary); background: var(--color-base-raised);"
          aria-label="Close modal"
        >
          <span class="material-symbols-outlined text-[18px]">close</span>
        </button>
      </div>

      <!-- Body -->
      <div class="p-5 space-y-6 overflow-y-auto hide-scrollbar" style="background: var(--color-base-bg);">
        <!-- Status -->
        <div class="space-y-2.5">
          <span class="block text-[11px] font-bold uppercase tracking-wider" style="color: var(--color-text-secondary);">Status</span>
          <div class="grid grid-cols-2 gap-2 w-full sm:grid-cols-5">
            {#each ['playing', 'completed', 'dropped', 'backlog', 'wishlist'] as st}
              <button
                type="button"
                onclick={() => status = st as any}
                class="py-2 w-full text-center text-[12px] font-semibold rounded-lg transition-all duration-200 capitalize"
                style="{status === st
                  ? 'background: var(--color-accent); color: #fff; box-shadow: var(--shadow-xs); border: 1px solid transparent;'
                  : 'background: var(--color-base-surface); color: var(--color-text-secondary); border: 1px solid var(--color-border);'}"
              >
                {st}
              </button>
            {/each}
          </div>
        </div>

        <!-- Rating & Recommended -->
        <div class="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div class="space-y-2.5">
            <span class="block text-[11px] font-bold uppercase tracking-wider" style="color: var(--color-text-secondary);">Rating</span>
            <div class="w-full rounded-xl h-[44px] px-3.5 flex items-center" style="background: var(--color-base-surface); border: 1px solid var(--color-border); box-shadow: var(--shadow-xs);">
              <RatingStars bind:rating={rating} interactive={true} size="md" />
            </div>
          </div>
          <div class="space-y-2.5">
            <span class="block text-[11px] font-bold uppercase tracking-wider" style="color: var(--color-text-secondary);">Recommended</span>
            <div class="flex gap-2 h-[44px]">
              <button type="button" onclick={() => recommended = true} class="flex-1 rounded-xl text-[12px] font-bold transition-colors" style="{recommended === true ? 'background: #059669; color: #fff; border: 1px solid transparent; box-shadow: var(--shadow-xs);' : 'background: var(--color-base-surface); color: var(--color-text-secondary); border: 1px solid var(--color-border);'}">Yes</button>
              <button type="button" onclick={() => recommended = false} class="flex-1 rounded-xl text-[12px] font-bold transition-colors" style="{recommended === false ? 'background: #dc2626; color: #fff; border: 1px solid transparent; box-shadow: var(--shadow-xs);' : 'background: var(--color-base-surface); color: var(--color-text-secondary); border: 1px solid var(--color-border);'}">No</button>
            </div>
          </div>
        </div>

        <!-- Time & Platform -->
        <div class="grid grid-cols-1 gap-5 sm:grid-cols-2">
          {#if status !== 'wishlist'}
            <div class="space-y-2.5">
              <label for="hours-played" class="block text-[11px] font-bold uppercase tracking-wider" style="color: var(--color-text-secondary);">Hours Played <span style="color: var(--color-text-tertiary); font-weight: normal; text-transform: none;">(optional)</span></label>
              <input
                id="hours-played"
                type="number"
                min="0"
                max="9999"
                onkeypress={(e) => {
                  if (e.key === '-' || e.key === '+' || e.key === 'e' || e.key === 'E') e.preventDefault();
                }}
                oninput={(e) => {
                  const target = e.target as HTMLInputElement;
                  let val = target.value;
                  if (val && Number(val) < 0) { target.value = ''; hoursPlayed = null; }
                }}
                bind:value={hoursPlayed}
                placeholder="e.g. 25"
                class="glass-input w-full h-[44px] rounded-xl px-3.5 text-[14px]"
                style="font-family: var(--font-sans);"
              />
            </div>
          {/if}
          <div class="space-y-2.5 min-h-[66px]">
            {#if game.platforms && game.platforms.length > 0}
              <label for="platform-played" class="block text-[11px] font-bold uppercase tracking-wider" style="color: var(--color-text-secondary);">Platform</label>
              <select
                id="platform-played"
                bind:value={platform}
                class="glass-input w-full h-[44px] rounded-xl px-3.5 text-[14px] cursor-pointer"
                style="font-family: var(--font-sans);"
              >
                <option value="">Select Platform...</option>
                {#each game.platforms as plat}
                  <option value={plat}>{plat}</option>
                {/each}
              </select>
            {/if}
          </div>
        </div>

        <!-- Dates -->
        {#if status === 'completed'}
          <div class="grid grid-cols-1 gap-5 sm:grid-cols-2" transition:slide={{ duration: 200 }}>
            <div class="space-y-2.5">
              <label for="start-date" class="block text-[11px] font-bold uppercase tracking-wider" style="color: var(--color-text-secondary);">Start date</label>
              <input
                id="start-date"
                type="date"
                bind:value={startDate}
                class="glass-input w-full h-[44px] rounded-xl px-3.5 text-[14px]"
                style="font-family: var(--font-sans);"
              />
            </div>
            <div class="space-y-2.5">
              <label for="end-date" class="block text-[11px] font-bold uppercase tracking-wider" style="color: var(--color-text-secondary);">End date</label>
              <input
                id="end-date"
                type="date"
                bind:value={endDate}
                class="glass-input w-full h-[44px] rounded-xl px-3.5 text-[14px]"
                style="font-family: var(--font-sans);"
              />
            </div>
          </div>
        {/if}

        <!-- Review -->
        <div class="space-y-2.5">
          <label for="review-thoughts" class="block text-[11px] font-bold uppercase tracking-wider" style="color: var(--color-text-secondary);">Review</label>
          <textarea
            id="review-thoughts"
            bind:value={review}
            placeholder="What did you think?"
            rows="3"
            maxlength="300"
            class="glass-input w-full rounded-xl py-3 px-3.5 text-[14px] resize-none"
            style="font-family: var(--font-sans);"
          ></textarea>
          <div class="flex justify-between items-center text-[11px] pt-1">
            <label class="flex items-center gap-1.5 cursor-pointer select-none transition-colors" style="color: var(--color-text-secondary);">
              <input
                type="checkbox"
                bind:checked={spoiler}
                class="rounded h-4 w-4 border"
                style="background: var(--color-base-surface); border-color: var(--color-border); color: #d97706; cursor: pointer;"
              />
              <span class="flex items-center gap-1 font-medium">
                <span class="material-symbols-outlined text-[15px]" style="color: #d97706;">warning</span>
                Contains Spoilers
              </span>
            </label>
            <span class="font-mono" style="color: var(--color-text-tertiary);">{review.length} / 300</span>
          </div>
        </div>

        <div class="grid grid-cols-1 gap-5 border-t pt-5 sm:grid-cols-2" style="border-color: var(--color-border);">
          <div class="space-y-2.5">
            <label for="difficulty" class="block text-[11px] font-bold uppercase tracking-wider" style="color: var(--color-text-secondary);">Difficulty</label>
            <select id="difficulty" bind:value={difficulty} class="glass-input w-full h-[44px] rounded-xl px-3.5 text-[14px] cursor-pointer" style="font-family: var(--font-sans);">
              <option value="">Select...</option>
              {#each ['Very Easy', 'Easy', 'Normal', 'Hard', 'Very Hard'] as option}
                <option value={option}>{option}</option>
              {/each}
            </select>
          </div>
          <div class="space-y-2.5">
            <span class="block text-[11px] font-bold uppercase tracking-wider" style="color: var(--color-text-secondary);">Would Replay</span>
            <div class="flex gap-2 h-[44px]">
              <button type="button" onclick={() => wouldReplay = true} class="flex-1 rounded-xl text-[12px] font-bold transition-colors" style="{wouldReplay === true ? 'background: #059669; color: #fff; border: 1px solid transparent; box-shadow: var(--shadow-xs);' : 'background: var(--color-base-surface); color: var(--color-text-secondary); border: 1px solid var(--color-border);'}">Yes</button>
              <button type="button" onclick={() => wouldReplay = false} class="flex-1 rounded-xl text-[12px] font-bold transition-colors" style="{wouldReplay === false ? 'background: #dc2626; color: #fff; border: 1px solid transparent; box-shadow: var(--shadow-xs);' : 'background: var(--color-base-surface); color: var(--color-text-secondary); border: 1px solid var(--color-border);'}">No</button>
            </div>
          </div>
        </div>
      </div>

      <!-- Footer -->
      <div class="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between" style="border-top: 1px solid var(--color-border); background: var(--color-base-surface);">
        {#if mode === 'create'}
          <!-- Share to Bluesky toggle -->
          <div class="relative flex items-center gap-2">
            <button
              type="button"
              onclick={() => shareToBluesky = !shareToBluesky}
              aria-pressed={shareToBluesky}
              aria-label="Share to Bluesky"
              class="flex items-center gap-2 cursor-pointer select-none transition-opacity hover:opacity-90"
            >
              <span class="material-symbols-outlined text-[18px]" style="color: {shareToBluesky ? '#0284c7' : 'var(--color-text-tertiary)'};">share</span>
              <span class="text-[13px] font-semibold" style="color: {shareToBluesky ? 'var(--color-text-primary)' : 'var(--color-text-secondary)'};">Share to Bluesky</span>
              <span class="relative inline-flex h-5 w-9 flex-shrink-0 cursor-pointer rounded-full transition-colors duration-200 ml-1" style="background: {shareToBluesky ? '#0284c7' : 'var(--color-border-strong)'};">
                <span class="pointer-events-none inline-block h-4 w-4 mt-0.5 ml-0.5 rounded-full bg-white shadow-sm transition-transform duration-200 {shareToBluesky ? 'translate-x-4' : 'translate-x-0'}"></span>
              </span>
            </button>
            <button
              type="button"
              onclick={() => showShareInfo = !showShareInfo}
              class="flex h-5 w-5 items-center justify-center rounded-full text-[12px] font-mono transition-colors"
              style="color: var(--color-text-tertiary); background: var(--color-base-raised);"
              aria-label="What happens when sharing to Bluesky?"
            >
              ?
            </button>
            {#if showShareInfo}
              <div class="absolute bottom-full left-0 mb-3 max-w-[18rem] rounded-xl px-4 py-3 text-[12px] leading-relaxed shadow-xl" style="background: var(--color-base-surface); border: 1px solid var(--color-border); color: var(--color-text-secondary);">
                skylog will publish your review with a generated share card image and a link back to the full review.
              </div>
            {/if}
          </div>
        {:else}
          <span class="text-[13px]" style="color: var(--color-text-tertiary);">Updates this log only.</span>
        {/if}

        <div class="flex w-full items-center justify-end gap-3 sm:w-auto">
          <button
            type="button"
            onclick={onClose}
            class="px-5 py-2.5 text-[13px] font-bold transition-colors rounded-xl"
            style="color: var(--color-text-secondary); background: var(--color-base-raised);"
          >
            Cancel
          </button>
          <button
            type="button"
            onclick={handleSave}
            disabled={isSaving}
            class="font-bold text-[13px] py-2.5 px-6 rounded-xl flex items-center gap-2 transition-all disabled:opacity-50"
            style="background: var(--color-accent); color: #fff; box-shadow: var(--shadow-sm);"
          >
            {#if isSaving}
              <span class="material-symbols-outlined text-[18px] animate-spin">progress_activity</span>
              Saving…
            {:else}
              {mode === 'edit' ? 'Save Changes' : 'Save Log'}
            {/if}
          </button>
        </div>
      </div>
    </div>
  </div>
{/if}
