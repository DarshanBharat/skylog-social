<script lang="ts">
  import { getPlatformBadge } from '$lib/platformBadges';

  interface Props {
    platform: string;
    compact?: boolean;
  }

  let { platform, compact = false }: Props = $props();

  const badge = $derived(getPlatformBadge(platform));
</script>

{#snippet iconSvg(type: string, compact: boolean)}
  {#if type === 'playstation'}
    <svg class={compact ? 'w-2.5 h-2.5 fill-current' : 'w-3 h-3 fill-current'} viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M8.984 2.596v17.547l3.915 1.261V6.688c0-.69.304-1.151.794-.991.636.18.76.814.76 1.505v5.875c2.441 1.193 4.362-.002 4.362-3.152 0-3.237-1.126-4.675-4.438-5.827-1.307-.448-3.728-1.186-5.39-1.502zm4.656 16.241l6.296-2.275c.715-.258.826-.625.246-.818-.586-.192-1.637-.139-2.357.123l-4.205 1.5V14.98l.24-.085s1.201-.42 2.913-.615c1.696-.18 3.785.03 5.437.661 1.848.601 2.04 1.472 1.576 2.072-.465.6-1.622 1.036-1.622 1.036l-8.544 3.107V18.86zM1.807 18.6c-1.9-.545-2.214-1.668-1.352-2.32.801-.586 2.16-1.052 2.16-1.052l5.615-2.013v2.313L4.205 17c-.705.271-.825.632-.239.826.586.195 1.637.15 2.343-.12L8.247 17v2.074c-.12.03-.256.044-.39.073-1.939.331-3.996.196-6.038-.479z"/>
    </svg>
  {:else if type === 'xbox'}
    <svg class={compact ? 'w-2.5 h-2.5 fill-current' : 'w-3 h-3 fill-current'} viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M4.102 21.033C6.211 22.881 8.977 24 12 24c3.026 0 5.789-1.119 7.902-2.967 1.877-1.912-4.316-8.709-7.902-11.417-3.582 2.708-9.779 9.505-7.898 11.417zm11.16-14.406c2.5 2.961 7.484 10.313 6.076 12.912C23.002 17.48 24 14.861 24 12.004c0-3.34-1.365-6.362-3.57-8.536 0 0-.027-.022-.082-.042-.063-.022-.152-.045-.281-.045-.592 0-1.985.434-4.805 3.246zM3.654 3.426c-.057.02-.082.041-.086.042C1.365 5.642 0 8.664 0 12.004c0 2.854.998 5.473 2.661 7.533-1.401-2.605 3.579-9.951 6.08-12.91-2.82-2.813-4.216-3.245-4.806-3.245-.131 0-.223.021-.281.046v-.002zM12 3.551S9.055 1.828 6.755 1.746c-.903-.033-1.454.295-1.521.339C7.379.646 9.659 0 11.984 0H12c2.334 0 4.605.646 6.766 2.085-.068-.046-.615-.372-1.52-.339C14.946 1.828 12 3.545 12 3.545v.006z"/>
    </svg>
  {:else if type === 'nintendo'}
    <svg class={compact ? 'w-2.5 h-2.5 fill-current' : 'w-3 h-3 fill-current'} viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M3.75 2.5h16.5A3.25 3.25 0 0123.5 5.75v12.5a3.25 3.25 0 01-3.25 3.25H3.75A3.25 3.25 0 01.5 18.25V5.75A3.25 3.25 0 013.75 2.5zm0 1.5A1.75 1.75 0 002 5.75v12.5C2 19.216 2.784 20 3.75 20h16.5A1.75 1.75 0 0022 18.25V5.75A1.75 1.75 0 0020.25 4H3.75zm3 2.75h4.25v10.5H6.75a2.25 2.25 0 01-2.25-2.25v-6.5a2.25 2.25 0 012.25-2.25zm10.5 0A2.25 2.25 0 0119.5 9v6.5a2.25 2.25 0 01-2.25 2.25H13V6.75h4.25zM8 9.25A1.25 1.25 0 109.25 10.5 1.25 1.25 0 008 9.25zm8 3a1.25 1.25 0 101.25 1.25A1.25 1.25 0 0016 12.25z"/>
    </svg>
  {:else if type === 'pc'}
    <svg class={compact ? 'w-2.5 h-2.5 fill-current' : 'w-3 h-3 fill-current'} viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M3 4h18a1 1 0 011 1v11a1 1 0 01-1 1h-7v2h3v1.5H7V19h3v-2H3a1 1 0 01-1-1V5a1 1 0 011-1zm0 1.5v10h18v-10H3z"/>
    </svg>
  {:else if type === 'steam'}
    <svg class={compact ? 'w-2.5 h-2.5 fill-current' : 'w-3 h-3 fill-current'} viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M12 2a10 10 0 00-9.72 12.33l4.71 1.95a3.53 3.53 0 013.38 2.48 3.57 3.57 0 003.57-3.56 3.4 3.4 0 00-.03-.46l3.51-2.51h.09a4.03 4.03 0 10-4.02-4.02v.06l-2.53 3.67a3.56 3.56 0 00-1.63-.4 3.5 3.5 0 00-1.42.3l-4.22-1.74A10 10 0 1112 22zm5.45 4.24a2.24 2.24 0 11-2.24 2.24 2.24 2.24 0 012.24-2.24zm-7.11 7.07a1.78 1.78 0 101.78 1.78 1.78 1.78 0 00-1.78-1.78z"/>
    </svg>
  {:else if type === 'apple'}
    <svg class={compact ? 'w-2.5 h-2.5 fill-current' : 'w-3 h-3 fill-current'} viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M16.365 1.43c0 1.14-.427 2.188-1.105 2.961-.734.83-1.932 1.47-3.006 1.384-.136-1.086.392-2.246 1.11-3.02.73-.79 1.986-1.36 3-1.325zm4.209 16.02c-.593 1.33-.878 1.922-1.642 3.09-1.067 1.633-2.574 3.668-4.438 3.683-1.657.017-2.084-1.08-4.334-1.068-2.249.013-2.718 1.089-4.375 1.072-1.863-.015-3.29-1.854-4.357-3.487C-1.555 16.21-.919 10.87 1.9 8.48c1.996-1.694 5.153-1.85 7.262-.83 1.993.962 2.817 1.03 4.942-.002 1.906-.927 4.772-.835 6.728.748-4.67 2.563-3.913 9.27-.258 11.053z"/>
    </svg>
  {:else if type === 'linux'}
    <svg class={compact ? 'w-2.5 h-2.5 fill-current' : 'w-3 h-3 fill-current'} viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M12 1c-2.27 0-4.1 2.26-4.1 5.04 0 1.52.5 2.89 1.3 3.81-.08.29-.2.82-.2 1.15 0 .43.17.8.44 1.08-.92.44-1.94 1.12-2.76 2.15C5.51 15.72 5 17.66 5 20v1h14v-1c0-2.34-.51-4.28-1.68-5.77-.82-1.03-1.84-1.71-2.76-2.15.27-.28.44-.65.44-1.08 0-.33-.12-.86-.2-1.15.8-.92 1.3-2.29 1.3-3.81C16.1 3.26 14.27 1 12 1zm-1.5 3.5c.41 0 .75.45.75 1s-.34 1-.75 1-.75-.45-.75-1 .34-1 .75-1zm3 0c.41 0 .75.45.75 1s-.34 1-.75 1-.75-.45-.75-1 .34-1 .75-1zM9 15.5c.9.47 1.91.75 3 .75s2.1-.28 3-.75c.92.39 2.57 1.37 3.16 3.75H5.84c.59-2.38 2.24-3.36 3.16-3.75z"/>
    </svg>
  {:else if type === 'ios'}
    <svg class={compact ? 'w-2.5 h-2.5 fill-current' : 'w-3 h-3 fill-current'} viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M8 2.5A1.5 1.5 0 019.5 1h5A1.5 1.5 0 0116 2.5v19a1.5 1.5 0 01-1.5 1.5h-5A1.5 1.5 0 018 21.5zm1.5 0v17h5v-17zm2.5 18.25a.75.75 0 100 1.5.75.75 0 000-1.5z"/>
    </svg>
  {:else if type === 'android'}
    <svg class={compact ? 'w-2.5 h-2.5 fill-current' : 'w-3 h-3 fill-current'} viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M7.2 8.3l-1.1-1.9.7-.4 1.2 2.1a8.33 8.33 0 018-.02l1.2-2.08.7.4-1.1 1.9A6.25 6.25 0 0119.25 13v5.5a1 1 0 01-2 0V16.5h-1v5a1 1 0 01-2 0v-5h-4.5v5a1 1 0 01-2 0v-5h-1v2a1 1 0 01-2 0V13A6.24 6.24 0 017.2 8.3zM9.5 11a.75.75 0 100-1.5A.75.75 0 009.5 11zm5 0a.75.75 0 100-1.5.75.75 0 000 1.5z"/>
    </svg>
  {:else if type === 'text'}
    <span>{badge.icon}</span>
  {:else if type === 'web'}
    <svg class={compact ? 'w-2.5 h-2.5 fill-none stroke-current' : 'w-3 h-3 fill-none stroke-current'} viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" stroke-width="1.8">
      <circle cx="12" cy="12" r="8.25"/>
      <path d="M3.75 12h16.5M12 3.75c2.2 2.4 3.3 5.15 3.3 8.25S14.2 17.85 12 20.25M12 3.75C9.8 6.15 8.7 8.9 8.7 12s1.1 5.85 3.3 8.25"/>
    </svg>
  {/if}
{/snippet}

<span
  class={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-1 ${badge.className} ${compact ? 'text-[8px]' : 'text-[9px]'}`}
  title={badge.label}
  aria-label={badge.label}
>
  <span class={`inline-flex items-center justify-center rounded-full border border-current/20 bg-black/15 font-mono font-bold leading-none ${compact ? 'min-w-4 h-4 px-1 text-[7px]' : 'min-w-5 h-5 px-1.5 text-[8px]'}`}>
    {#if badge.iconType && badge.iconType !== 'text'}
      {@render iconSvg(badge.iconType, compact)}
    {:else}
      {badge.icon}
    {/if}
  </span>
  <span class="font-mono uppercase tracking-[0.14em]">
    {badge.shortLabel}
  </span>
</span>
