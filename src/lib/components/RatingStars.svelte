<script lang="ts">
  interface Props {
    rating: number; // 0 to 10 scale
    onChange?: (rating: number) => void;
    interactive?: boolean;
    size?: 'sm' | 'md' | 'lg';
  }

  let { rating = $bindable(0), onChange, interactive = false, size = 'md' }: Props = $props();

  let hoverRating = $state<number | null>(null);

  const descriptors: Record<number, string> = {
    1: 'Awful',
    2: 'Awful',
    3: 'Bad',
    4: 'Bad',
    5: 'Average',
    6: 'Average',
    7: 'Good',
    8: 'Good',
    9: 'Amazing',
    10: 'Masterpiece'
  };

  const sizeClasses = {
    sm: 'text-[14px]',
    md: 'text-[20px]',
    lg: 'text-[28px]'
  };

  function formatVal(v: number): string {
    const half = v / 2;
    return half % 1 === 0 ? String(half) : half.toFixed(1);
  }

  function handleMouseMove(e: MouseEvent, index: number) {
    if (!interactive) return;
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const x = e.clientX - rect.left;
    const isHalf = x < rect.width / 2;
    hoverRating = index * 2 - (isHalf ? 1 : 0);
  }

  function handleMouseLeave() {
    hoverRating = null;
  }

  function handleClick(index: number, isHalf: boolean) {
    if (!interactive) return;
    const newRating = index * 2 - (isHalf ? 1 : 0);
    // Toggle off if clicking the same rating
    if (rating === newRating) {
      rating = 0;
    } else {
      rating = newRating;
    }
    if (onChange) onChange(rating);
  }

  function handleKeyDown(e: KeyboardEvent) {
    if (!interactive) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      rating = Math.min(10, rating + 1);
      if (onChange) onChange(rating);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      rating = Math.max(0, rating - 1);
      if (onChange) onChange(rating);
    } else if (e.key === 'Home') {
      e.preventDefault();
      rating = 0;
      if (onChange) onChange(rating);
    } else if (e.key === 'End') {
      e.preventDefault();
      rating = 10;
      if (onChange) onChange(rating);
    }
  }
</script>

{#snippet starsList(displayRating: number)}
  {#each Array(5) as _, i}
    {@const starIndex = i + 1}
    {@const isFilled = displayRating >= starIndex * 2}
    {@const isHalf = displayRating === starIndex * 2 - 1}

    <button
      type="button"
      tabindex="-1"
      class="relative flex items-center justify-center cursor-pointer transition-transform duration-150 active:scale-90 border-0 bg-transparent p-0 outline-none {interactive ? 'hover:scale-110' : ''}"
      onmousemove={(e) => handleMouseMove(e, starIndex)}
      onclick={(e) => {
        const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
        const x = e.clientX - rect.left;
        const clickIsHalf = x < rect.width / 2;
        handleClick(starIndex, clickIsHalf);
      }}
    >
      {#if isFilled}
        <span class="material-symbols-outlined {sizeClasses[size]} text-[#f0e3a6]" style="font-variation-settings: 'FILL' 1;">star</span>
      {:else if isHalf}
        <span class="material-symbols-outlined {sizeClasses[size]} text-[#f0e3a6]">star_half</span>
      {:else}
        <span class="material-symbols-outlined {sizeClasses[size]} text-zinc-700" style="font-variation-settings: 'FILL' 0;">star</span>
      {/if}
    </button>
  {/each}
{/snippet}

{#if interactive}
  {@const activeVal = hoverRating !== null ? hoverRating : rating}
  <div 
    class="flex items-center select-none outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 focus-visible:ring-offset-black rounded-sm p-0.5"
    role="slider"
    tabindex="0"
    aria-label="Rating"
    aria-valuenow={rating}
    aria-valuemin="0"
    aria-valuemax="10"
    aria-valuetext={`${formatVal(rating)}/5 (${descriptors[rating] || 'Unrated'})`}
    onmouseleave={handleMouseLeave}
    onkeydown={handleKeyDown}
  >
    {@render starsList(activeVal)}
    
    {#if activeVal > 0}
      <span class="ml-3 font-mono text-[12px] text-zinc-100 transition-all">
        {formatVal(activeVal)}/5 ({descriptors[activeVal] || 'Unrated'})
      </span>
    {/if}
  </div>
{:else}
  <div class="flex items-center select-none p-0.5">
    {@render starsList(rating)}
    
    {#if rating > 0}
      <span class="ml-2 font-mono text-[11px] text-zinc-400/70">{formatVal(rating)}</span>
    {/if}
  </div>
{/if}
