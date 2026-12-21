<script lang="ts">
  import { resolveAvatar } from '$lib/avatar';

  interface SocialsRecord {
    discord?: string;
    psn?: string;
    xbox?: string;
    steam?: string;
    nintendo?: string;
    epic?: string;
    riot?: string;
    battleNet?: string;
  }

  interface Props {
    profile: any;
    handle: string;
    socials: SocialsRecord | null;
    hasAnySocials: boolean;
    isOwnProfile: boolean;
    stats: {
      total: number;
      completedCount: number;
      playingCount: number;
      avgRating: string;
    };
    playtimeStats: {
      total: number;
      custom: number;
      estimated: number;
      fallbackCount: number;
    };
    copyToClipboard: (text: string | undefined, label: string) => void;
    getSteamLink: (val: string) => string;
    onEditSocialsClick: () => void;
  }

  let {
    profile,
    handle,
    socials,
    hasAnySocials,
    isOwnProfile,
    stats,
    playtimeStats,
    copyToClipboard,
    getSteamLink,
    onEditSocialsClick
  }: Props = $props();
</script>


<div class="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-x-6 gap-y-3 lg:gap-x-8 pt-6 lg:pt-8 pb-6 border-b border-[var(--color-border)] items-center">
  
  <!-- Left Side: Profile Info -->
  <div class="flex flex-col gap-5 min-w-0 flex-grow w-full lg:w-auto lg:max-w-2xl">
    
    <div class="flex flex-col sm:flex-row items-center gap-6">
      <!-- Avatar -->
      <div class="w-24 h-24 rounded-[1.25rem] overflow-hidden flex-shrink-0 bg-[var(--color-base-raised)] shadow-sm ring-1 ring-black/5">
        <img 
          src={resolveAvatar(profile.avatar, profile.displayName, handle)} 
          alt={handle} 
          class="w-full h-full object-cover" 
        />
      </div>

      <!-- Identity & Bio -->
      <div class="flex flex-col items-center sm:items-start text-center sm:text-left gap-3 pt-1 min-w-0 w-full">
        <div class="flex flex-col gap-1.5">
          <h1 class="text-[26px] font-semibold leading-tight tracking-tight break-words text-[var(--color-text-primary)]">
            {profile.displayName || handle}
          </h1>
          <div>
            <span class="text-[13px] font-mono text-[var(--color-text-secondary)] break-all">
              @{handle}
            </span>
          </div>
        </div>

        {#if profile.description}
          <p class="font-sans leading-relaxed text-[var(--color-text-secondary)] text-[14px] max-w-xl break-words">
            {profile.description}
          </p>
        {/if}

        <div class="flex flex-wrap justify-center sm:justify-start items-center gap-x-4 gap-y-2 text-[13px] text-[var(--color-text-secondary)]">
          <span><span class="font-semibold text-[var(--color-text-primary)]">{profile.followersCount || 0}</span> followers</span>
          <span><span class="font-semibold text-[var(--color-text-primary)]">{profile.followsCount || 0}</span> following</span>
        </div>
      </div>
    </div>
  </div>

  <!-- Right Side: Stats Panel & Socials -->
  <div class="min-w-0 w-full flex flex-col items-center lg:items-end gap-3">
    
    <!-- Stats Grid -->
    <div class="profile-summary grid w-full grid-cols-6 gap-2 sm:grid-cols-5 bg-[var(--color-base-raised)] border border-[var(--color-border)] rounded-2xl p-2.5">
      <div class="summary-stat col-span-2 sm:col-span-1 min-w-0 flex flex-col items-center justify-center rounded-xl bg-[var(--color-base-surface)] px-1.5 py-3 lg:min-w-[70px] lg:px-3">
        <span class="text-[20px] font-semibold tracking-tight text-[var(--color-text-primary)]">{stats.total}</span>
        <span class="text-[10px] font-medium text-[var(--color-text-secondary)] uppercase mt-0.5">Logged</span>
      </div>
      <div class="summary-stat col-span-2 sm:col-span-1 min-w-0 flex flex-col items-center justify-center rounded-xl bg-[var(--color-base-surface)] px-1.5 py-3 lg:min-w-[70px] lg:px-3">
        <span class="text-[20px] font-semibold tracking-tight text-[var(--color-text-primary)]">{stats.completedCount}</span>
        <span class="text-[10px] font-medium text-[var(--color-text-secondary)] uppercase mt-0.5">Done</span>
      </div>
      <div class="summary-stat col-span-2 sm:col-span-1 min-w-0 flex flex-col items-center justify-center rounded-xl bg-[var(--color-base-surface)] px-1.5 py-3 lg:min-w-[70px] lg:px-3 group relative">
        <span class="text-[20px] font-semibold tracking-tight text-[var(--color-text-primary)]">
          {playtimeStats.total}h
        </span>
        <span class="text-[10px] font-medium text-[var(--color-text-secondary)] uppercase mt-0.5 flex gap-0.5 items-center">
          Playtime {#if playtimeStats.fallbackCount > 0}*{/if}
        </span>
        {#if playtimeStats.fallbackCount > 0}
          <div class="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 hidden w-[200px] rounded-xl px-3 py-2 text-[11px] leading-relaxed shadow-lg group-hover:block z-50 text-left pointer-events-none surface-card">
            Includes {playtimeStats.estimated}h of estimates for {playtimeStats.fallbackCount} games.
          </div>
        {/if}
      </div>
      <div class="summary-stat col-span-2 sm:col-span-1 min-w-0 flex flex-col items-center justify-center rounded-xl bg-[var(--color-base-surface)] px-1.5 py-3 lg:min-w-[70px] lg:px-3">
        <span class="text-[20px] font-semibold tracking-tight text-[var(--color-text-primary)]">{stats.avgRating}</span>
        <span class="text-[10px] font-medium text-[var(--color-text-secondary)] uppercase mt-0.5">Rating</span>
      </div>
      <div class="summary-stat col-span-2 sm:col-span-1 min-w-0 flex flex-col items-center justify-center rounded-xl bg-[var(--color-base-surface)] px-1.5 py-3 lg:min-w-[70px] lg:px-3">
        <span class="text-[20px] font-semibold tracking-tight text-[var(--color-text-primary)]">{stats.playingCount}</span>
        <span class="text-[10px] font-medium text-[var(--color-text-secondary)] uppercase mt-0.5">Playing</span>
      </div>
    </div>

  </div>

    <!-- Socials span the full profile width -->
    {#if (hasAnySocials && socials) || isOwnProfile}
      <div class="profile-socials flex flex-wrap gap-2 justify-center lg:justify-end items-center w-full min-w-0 lg:col-span-2">
        {#if isOwnProfile}
          <button 
            onclick={onEditSocialsClick}
            class="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--color-border)] hover:border-[var(--color-border-strong)] text-[12px] font-medium text-[var(--color-text-primary)] transition-colors cursor-pointer focus:outline-none"
          >
            <span class="material-symbols-outlined text-[14px]">edit</span>
            Edit Socials
          </button>
        {/if}
        {#if socials?.discord}
          <button onclick={() => copyToClipboard(socials?.discord, 'Discord tag')} class="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--color-base-raised)] hover:bg-[var(--color-base-sunken)] border border-[var(--color-border)] text-[12px] font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] transition-colors cursor-pointer focus:outline-none" title="Click to copy Discord tag">
            <svg class="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189Z"/></svg>
            <span>{socials?.discord}</span>
          </button>
        {/if}
        {#if socials?.psn}
          <a href="https://psnprofiles.com/{socials?.psn}" target="_blank" rel="noopener noreferrer" class="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--color-base-raised)] hover:bg-[var(--color-base-sunken)] border border-[var(--color-border)] text-[12px] font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] transition-colors focus:outline-none" title="View PSN Profile">
            <svg class="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M8.984 2.596v17.547l3.915 1.261V6.688c0-.69.304-1.151.794-.991.636.18.76.814.76 1.505v5.875c2.441 1.193 4.362-.002 4.362-3.152 0-3.237-1.126-4.675-4.438-5.827-1.307-.448-3.728-1.186-5.39-1.502zm4.656 16.241l6.296-2.275c.715-.258.826-.625.246-.818-.586-.192-1.637-.139-2.357.123l-4.205 1.5V14.98l.24-.085s1.201-.42 2.913-.615c1.696-.18 3.785.03 5.437.661 1.848.601 2.04 1.472 1.576 2.072-.465.6-1.622 1.036-1.622 1.036l-8.544 3.107V18.86zM1.807 18.6c-1.9-.545-2.214-1.668-1.352-2.32.801-.586 2.16-1.052 2.16-1.052l5.615-2.013v2.313L4.205 17c-.705.271-.825.632-.239.826.586.195 1.637.15 2.343-.12L8.247 17v2.074c-.12.03-.256.044-.39.073-1.939.331-3.996.196-6.038-.479z"/></svg>
            <span>{socials?.psn}</span>
          </a>
        {/if}
        {#if socials?.xbox}
          <a href="https://account.xbox.com/en-us/profile?gamertag={encodeURIComponent(socials?.xbox)}" target="_blank" rel="noopener noreferrer" class="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--color-base-raised)] hover:bg-[var(--color-base-sunken)] border border-[var(--color-border)] text-[12px] font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] transition-colors focus:outline-none" title="View Xbox Gamertag">
            <svg class="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M4.102 21.033C6.211 22.881 8.977 24 12 24c3.026 0 5.789-1.119 7.902-2.967 1.877-1.912-4.316-8.709-7.902-11.417-3.582 2.708-9.779 9.505-7.898 11.417zm11.16-14.406c2.5 2.961 7.484 10.313 6.076 12.912C23.002 17.48 24 14.861 24 12.004c0-3.34-1.365-6.362-3.57-8.536 0 0-.027-.022-.082-.042-.063-.022-.152-.045-.281-.045-.592 0-1.985.434-4.805 3.246zM3.654 3.426c-.057.02-.082.041-.086.042C1.365 5.642 0 8.664 0 12.004c0 2.854.998 5.473 2.661 7.533-1.401-2.605 3.579-9.951 6.08-12.91-2.82-2.813-4.216-3.245-4.806-3.245-.131 0-.223.021-.281.046v-.002zM12 3.551S9.055 1.828 6.755 1.746c-.903-.033-1.454.295-1.521.339C7.379.646 9.659 0 11.984 0H12c2.334 0 4.605.646 6.766 2.085-.068-.046-.615-.372-1.52-.339C14.946 1.828 12 3.545 12 3.545v.006z"/></svg>
            <span>{socials?.xbox}</span>
          </a>
        {/if}
        {#if socials?.steam}
          <a href={getSteamLink(socials?.steam)} target="_blank" rel="noopener noreferrer" class="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--color-base-raised)] hover:bg-[var(--color-base-sunken)] border border-[var(--color-border)] text-[12px] font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] transition-colors focus:outline-none" title="View Steam Profile">
            <svg class="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M11.979 0C5.678 0 .511 4.86.022 11.037l6.432 2.658c.545-.371 1.203-.59 1.912-.59.063 0 .125.004.188.006l2.861-4.142V8.91c0-2.495 2.028-4.524 4.524-4.524 2.494 0 4.524 2.031 4.524 4.527s-2.03 4.525-4.524 4.525h-.105l-4.076 2.911c0 .052.004.105.004.159 0 1.875-1.515 3.396-3.39 3.396-1.635 0-3.016-1.173-3.331-2.727L.436 15.27C1.862 20.307 6.486 24 11.979 24c6.627 0 11.999-5.373 11.999-12S18.605 0 11.979 0zM7.54 18.21l-1.473-.61c.262.543.714.999 1.314 1.25 1.297.539 2.793-.076 3.332-1.375.263-.63.264-1.319.005-1.949s-.75-1.121-1.377-1.383c-.624-.26-1.29-.249-1.878-.03l1.523.63c.956.4 1.409 1.5 1.009 2.455-.397.957-1.497 1.41-2.454 1.012H7.54zm11.415-9.303c0-1.662-1.353-3.015-3.015-3.015-1.665 0-3.015 1.353-3.015 3.015 0 1.665 1.35 3.015 3.015 3.015 1.663 0 3.015-1.35 3.015-3.015zm-5.273-.005c0-1.252 1.013-2.266 2.265-2.266 1.249 0 2.266 1.014 2.266 2.266 0 1.251-1.017 2.265-2.266 2.265-1.253 0-2.265-1.014-2.265-2.265z"/></svg>
            <span>{socials?.steam.includes('steamcommunity.com') ? 'Steam Profile' : socials?.steam}</span>
          </a>
        {/if}
        {#if socials?.nintendo}
          <button onclick={() => copyToClipboard(socials?.nintendo, 'Nintendo Friend Code')} class="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--color-base-raised)] hover:bg-[var(--color-base-sunken)] border border-[var(--color-border)] text-[12px] font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] transition-colors focus:outline-none" title="Click to copy Switch Friend Code">
            <svg class="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M14.176 24h3.674c3.376 0 6.15-2.774 6.15-6.15V6.15C24 2.775 21.226 0 17.85 0H14.1c-.074 0-.15.074-.15.15v23.7c-.001.076.075.15.226.15zm4.574-13.199c1.351 0 2.399 1.125 2.399 2.398 0 1.352-1.125 2.4-2.399 2.4-1.35 0-2.4-1.049-2.4-2.4-.075-1.349 1.05-2.398 2.4-2.398zM11.4 0H6.15C2.775 0 0 2.775 0 6.15v11.7C0 21.226 2.775 24 6.15 24h5.25c.074 0 .15-.074.15-.149V.15c.001-.076-.075-.15-.15-.15zM9.676 22.051H6.15c-2.326 0-4.201-1.875-4.201-4.201V6.15c0-2.326 1.875-4.201 4.201-4.201H9.6l.076 20.102zM3.75 7.199c0 1.275.975 2.25 2.25 2.25s2.25-.975 2.25-2.25c0-1.273-.975-2.25-2.25-2.25s-2.25.977-2.25 2.25z"/></svg>
            <span>{socials?.nintendo}</span>
          </button>
        {/if}
        {#if socials?.epic}
          <button onclick={() => copyToClipboard(socials?.epic, 'Epic Games username')} class="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--color-base-raised)] hover:bg-[var(--color-base-sunken)] border border-[var(--color-border)] text-[12px] font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] transition-colors focus:outline-none" title="Click to copy Epic Games username">
            <svg class="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M3.537 0C2.165 0 1.66.506 1.66 1.879V18.44a4.262 4.262 0 00.02.433c.031.3.037.59.316.92.027.033.311.245.311.245.153.075.258.13.43.2l8.335 3.491c.433.199.614.276.928.27h.002c.314.006.495-.071.928-.27l8.335-3.492c.172-.07.277-.124.43-.2 0 0 .284-.211.311-.243.28-.33.285-.621.316-.92a4.261 4.261 0 00.02-.434V1.879c0-1.373-.506-1.88-1.878-1.88zm13.366 3.11h.68c1.138 0 1.688.553 1.688 1.696v1.88h-1.374v-1.8c0-.369-.17-.54-.523-.54h-.235c-.367 0-.537.17-.537.539v5.81c0 .369.17.54.537.54h.262c.353 0 .523-.171.523-.54V8.619h1.373v2.143c0 1.144-.562 1.71-1.7 1.71h-.694c-1.138 0-1.7-.566-1.7-1.71V4.82c0-1.144.562-1.709 1.7-1.709zm-12.186.08h3.114v1.274H6.117v2.603h1.648v1.275H6.117v2.774h1.74v1.275h-3.14zm3.816 0h2.198c1.138 0 1.7.564 1.7 1.708v2.445c0 1.144-.562 1.71-1.7 1.71h-.799v3.338h-1.4zm4.53 0h1.4v9.201h-1.4zm-3.13 1.235v3.392h.575c.354 0 .523-.171.523-.54V4.965c0-.368-.17-.54-.523-.54zm-3.74 10.147a1.708 1.708 0 01.045 0zm11.963.008a2.006 2.006 0 01.612.094 1.61 1.61 0 01.507.277l-.386.546a1.562 1.562 0 00-.39-.205 1.178 1.178 0 00-.388-.07.347.347 0 00-.208.052.154.154 0 00-.07.127v.008a.158.158 0 00.022.084.198.198 0 00.076.066.831.831 0 00.147.06.828.828 0 00.236.061c.15.033.29.074.43.122.14.045.25.101.328.17a.678.678 0 01.207.24c.062.096.086.208.071.337v.008c-.006.143-.033.27-.081.382a.82.82 0 01-.229.285 1.032 1.032 0 01-.353.18 1.606 1.606 0 01-.46.061 2.16 2.16 0 01-.71-.116 1.718 1.718 0 01-.593-.346l.43-.514c.277.223.578.335.9.335a.457.457 0 00.236-.05.157.157 0 00.082-.142v-.008a.15.15 0 00-.02-.077.204.204 0 00-.073-.066.753.753 0 00-.143-.062c-.07-.021-.148-.041-.233-.062a4.912 4.912 0 01-.413-.113 1.26 1.26 0 01-.331-.16.72.72 0 01-.222-.243.73.73 0 01-.082-.36v-.008c.006-.143.03-.263.074-.359a.794.794 0 01.214-.283 1.007 1.007 0 01.34-.185 1.423 1.423 0 01.448-.066 2.006 2.006 0 01.025 0zm-9.358.025h.742l1.183 2.81h-.825l-.203-.499H8.623l-.198.498h-.81zm2.197.02h.814l.663 1.08.663-1.08h.814v2.79h-.766v-1.602l-.711 1.091h-.016l-.707-1.083v1.593h-.754zm3.469 0h2.235v.658h-1.473v.422h1.334v.61h-1.334v.442h1.493v.658h-2.255zm-5.3.897l-.315.793h.624zm-1.145 5.19h8.014l-4.09 1.348z"/></svg>
            <span>{socials?.epic}</span>
          </button>
        {/if}
        {#if socials?.riot}
          <button onclick={() => copyToClipboard(socials?.riot, 'Riot ID')} class="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--color-base-raised)] hover:bg-[var(--color-base-sunken)] border border-[var(--color-border)] text-[12px] font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] transition-colors focus:outline-none" title="Click to copy Riot ID">
            <span class="flex h-3.5 w-3.5 items-center justify-center rounded-[3px] bg-[var(--color-border)] font-mono text-[9px] font-bold text-[var(--color-text-primary)]">R</span>
            <span>{socials?.riot}</span>
          </button>
        {/if}
        {#if socials?.battleNet}
          <button onclick={() => copyToClipboard(socials?.battleNet, 'Battle.net BattleTag')} class="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--color-base-raised)] hover:bg-[var(--color-base-sunken)] border border-[var(--color-border)] text-[12px] font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] transition-colors focus:outline-none" title="Click to copy Battle.net BattleTag">
            <span class="flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[var(--color-border)] font-mono text-[9px] font-bold text-[var(--color-text-primary)]">B</span>
            <span>{socials?.battleNet}</span>
          </button>
        {/if}
      </div>
    {/if}
</div>

<style>
  .summary-stat:nth-child(n + 4) { grid-column: span 3; }
  .profile-socials > :global(button),
  .profile-socials > :global(a) {
    min-height: 44px;
    min-width: 0;
    max-width: 100%;
    flex-shrink: 0;
  }
  .profile-socials :global(svg),
  .profile-socials :global(.material-symbols-outlined) { flex-shrink: 0; }
  .profile-socials > :global(button) > :global(span:last-child),
  .profile-socials > :global(a) > :global(span:last-child) {
    overflow-wrap: anywhere;
    text-align: left;
  }
  @media (min-width: 640px) {
    .summary-stat:nth-child(n + 4) { grid-column: span 1; }
  }
  @media (min-width: 1024px) {
    .profile-socials {
      justify-content: flex-end;
      max-width: 100%;
    }
  }
</style>
