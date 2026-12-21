<script lang="ts">
  import { fade, fly } from 'svelte/transition';
  import { type SocialsRecord } from '$lib/atproto/socials.svelte';

  interface Props {
    isOpen: boolean;
    socials: SocialsRecord | null;
    onClose: () => void;
    onSave: (record: SocialsRecord) => Promise<void>;
  }

  let { isOpen = $bindable(false), socials, onClose, onSave }: Props = $props();

  let discord = $state('');
  let psn = $state('');
  let xbox = $state('');
  let steam = $state('');
  let nintendo = $state('');
  let epic = $state('');
  let riot = $state('');
  let battleNet = $state('');
  let isSaving = $state(false);

  let wasOpen = false;
  let hasLocalChanges = false;
  let loadedSocialsKey = '';

  function getSocialsKey(record: SocialsRecord | null) {
    return JSON.stringify(record || {});
  }

  function loadSocialsIntoFields() {
    discord = socials?.discord || '';
    psn = socials?.psn || '';
    xbox = socials?.xbox || '';
    steam = socials?.steam || '';
    nintendo = socials?.nintendo || '';
    epic = socials?.epic || '';
    riot = socials?.riot || '';
    battleNet = socials?.battleNet || '';
    loadedSocialsKey = getSocialsKey(socials);
    hasLocalChanges = false;
  }

  function markChanged() {
    hasLocalChanges = true;
  }

  $effect(() => {
    const socialsKey = getSocialsKey(socials);

    if (isOpen && !wasOpen) {
      loadSocialsIntoFields();
    } else if (isOpen && !hasLocalChanges && socialsKey !== loadedSocialsKey) {
      loadSocialsIntoFields();
    } else if (!isOpen && wasOpen) {
      hasLocalChanges = false;
    }

    wasOpen = isOpen;
  });

  async function handleSave() {
    isSaving = true;
    try {
      await onSave({
        discord: discord.trim(),
        psn: psn.trim(),
        xbox: xbox.trim(),
        steam: steam.trim(),
        nintendo: nintendo.trim(),
        epic: epic.trim(),
        riot: riot.trim(),
        battleNet: battleNet.trim()
      });
      isOpen = false;
    } catch (err) {
      console.error('Failed to save socials:', err);
    } finally {
      isSaving = false;
    }
  }
</script>

{#if isOpen}
  <div
    class="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-xs"
    transition:fade={{ duration: 150 }}
    onclick={onClose}
    onkeydown={(e) => { if (e.key === 'Escape') onClose(); }}
    role="button"
    tabindex="-1"
    aria-label="Close modal"
  >
    <div
      class="relative w-full max-w-lg max-h-[calc(100svh-1.5rem)] rounded-sm border border-[#262626] bg-[#201f1f] shadow-2xl flex flex-col sm:max-h-[calc(100svh-2rem)]"
      transition:fly={{ y: 15, duration: 200 }}
      onclick={(e) => e.stopPropagation()}
      onkeydown={(e) => e.stopPropagation()}
      role="dialog"
      aria-modal="true"
      tabindex="-1"
    >
      <!-- Header -->
      <div class="flex items-center justify-between p-5 border-b border-[#262626]">
        <div class="flex items-center gap-3.5 min-w-0">
          <span class="material-symbols-outlined text-[20px] text-[#f38020]">contact_mail</span>
          <h2 class="font-sans text-[16px] font-bold text-white truncate">Edit Gaming Socials</h2>
        </div>
        <button
          onclick={onClose}
          class="h-10 w-10 flex items-center justify-center text-[#bfc9c4] hover:text-white rounded-full border border-transparent hover:border-white/10 hover:bg-white/5 transition-all flex-shrink-0 cursor-pointer focus:outline-none"
          aria-label="Close modal"
        >
          <span class="material-symbols-outlined text-[20px]">close</span>
        </button>
      </div>

      <!-- Body -->
      <div class="p-4 sm:p-5 space-y-5 overflow-y-auto text-left">
        <p class="font-sans text-[13px] text-[#bfc9c4] leading-relaxed">
          Link your gaming platforms to display them on your profile card. Other users can copy your usernames or click links to view your gaming profiles directly.
        </p>

        <div class="rounded-sm border border-slate-500/30 bg-slate-500/10 p-4 space-y-2">
          <div class="flex items-center gap-2 font-mono text-[10px] uppercase tracking-widest text-slate-200">
            <span class="material-symbols-outlined text-[16px]">download</span>
            Steam Import
          </div>
          <p class="font-sans text-[12px] leading-relaxed text-[#bfc9c4]">
            Want to pull your owned Steam library into skylog? Add your Steam profile here, then use the Steam Import tool from your profile header.
          </p>
        </div>

        <!-- Discord -->
        <div class="space-y-2">
          <label for="discord" class="block font-mono text-[10px] uppercase tracking-wider text-[#bfc9c4] flex items-center gap-1.5">
            <span class="w-1.5 h-1.5 rounded-full bg-indigo-500"></span>
            Discord Username
          </label>
          <input
            id="discord"
            type="text"
            bind:value={discord}
            oninput={markChanged}
            placeholder="e.g. username or username#0000"
            class="w-full bg-zinc-900 border border-[#262626] rounded-sm py-2 px-3 font-sans text-[13px] text-white placeholder-zinc-700 focus:outline-none focus:border-white focus:ring-1 focus:ring-white transition-all"
          />
        </div>

        <!-- PlayStation Network -->
        <div class="space-y-2">
          <label for="psn" class="block font-mono text-[10px] uppercase tracking-wider text-[#bfc9c4] flex items-center gap-1.5">
            <span class="w-1.5 h-1.5 rounded-full bg-blue-500"></span>
            PlayStation Network (PSN ID)
          </label>
          <input
            id="psn"
            type="text"
            bind:value={psn}
            oninput={markChanged}
            placeholder="e.g. PSNOnlineID"
            class="w-full bg-zinc-900 border border-[#262626] rounded-sm py-2 px-3 font-sans text-[13px] text-white placeholder-zinc-700 focus:outline-none focus:border-white focus:ring-1 focus:ring-white transition-all"
          />
        </div>

        <!-- Xbox Gamertag -->
        <div class="space-y-2">
          <label for="xbox" class="block font-mono text-[10px] uppercase tracking-wider text-[#bfc9c4] flex items-center gap-1.5">
            <span class="w-1.5 h-1.5 rounded-full bg-green-500"></span>
            Xbox Live Gamertag
          </label>
          <input
            id="xbox"
            type="text"
            bind:value={xbox}
            oninput={markChanged}
            placeholder="e.g. XboxGamertag"
            class="w-full bg-zinc-900 border border-[#262626] rounded-sm py-2 px-3 font-sans text-[13px] text-white placeholder-zinc-700 focus:outline-none focus:border-white focus:ring-1 focus:ring-white transition-all"
          />
        </div>

        <!-- Steam -->
        <div class="space-y-2">
          <label for="steam" class="block font-mono text-[10px] uppercase tracking-wider text-[#bfc9c4] flex items-center gap-1.5">
            <span class="w-1.5 h-1.5 rounded-full bg-slate-500"></span>
            Steam Profile URL or Custom ID
          </label>
          <input
            id="steam"
            type="text"
            bind:value={steam}
            oninput={markChanged}
            placeholder="e.g. https://steamcommunity.com/id/username or profile ID"
            class="w-full bg-zinc-900 border border-[#262626] rounded-sm py-2 px-3 font-sans text-[13px] text-white placeholder-zinc-700 focus:outline-none focus:border-white focus:ring-1 focus:ring-white transition-all"
          />
        </div>

        <!-- Nintendo Friend Code -->
        <div class="space-y-2">
          <label for="nintendo" class="block font-mono text-[10px] uppercase tracking-wider text-[#bfc9c4] flex items-center gap-1.5">
            <span class="w-1.5 h-1.5 rounded-full bg-red-500"></span>
            Nintendo Switch Friend Code
          </label>
          <input
            id="nintendo"
            type="text"
            bind:value={nintendo}
            oninput={markChanged}
            placeholder="e.g. SW-1234-5678-9012"
            class="w-full bg-zinc-900 border border-[#262626] rounded-sm py-2 px-3 font-sans text-[13px] text-white placeholder-zinc-700 focus:outline-none focus:border-white focus:ring-1 focus:ring-white transition-all"
          />
        </div>

        <!-- Epic Games -->
        <div class="space-y-2">
          <label for="epic" class="block font-mono text-[10px] uppercase tracking-wider text-[#bfc9c4] flex items-center gap-1.5">
            <span class="w-1.5 h-1.5 rounded-full bg-zinc-400"></span>
            Epic Games Username
          </label>
          <input
            id="epic"
            type="text"
            bind:value={epic}
            oninput={markChanged}
            placeholder="e.g. EpicUsername"
            class="w-full bg-zinc-900 border border-[#262626] rounded-sm py-2 px-3 font-sans text-[13px] text-white placeholder-zinc-700 focus:outline-none focus:border-white focus:ring-1 focus:ring-white transition-all"
          />
        </div>

        <!-- Riot -->
        <div class="space-y-2">
          <label for="riot" class="block font-mono text-[10px] uppercase tracking-wider text-[#bfc9c4] flex items-center gap-1.5">
            <span class="w-1.5 h-1.5 rounded-full bg-rose-500"></span>
            Riot ID
          </label>
          <input
            id="riot"
            type="text"
            bind:value={riot}
            oninput={markChanged}
            placeholder="e.g. PlayerName#TAG"
            class="w-full bg-zinc-900 border border-[#262626] rounded-sm py-2 px-3 font-sans text-[13px] text-white placeholder-zinc-700 focus:outline-none focus:border-white focus:ring-1 focus:ring-white transition-all"
          />
        </div>

        <!-- Battle.net -->
        <div class="space-y-2">
          <label for="battle-net" class="block font-mono text-[10px] uppercase tracking-wider text-[#bfc9c4] flex items-center gap-1.5">
            <span class="w-1.5 h-1.5 rounded-full bg-sky-500"></span>
            Battle.net BattleTag
          </label>
          <input
            id="battle-net"
            type="text"
            bind:value={battleNet}
            oninput={markChanged}
            placeholder="e.g. PlayerName#1234"
            class="w-full bg-zinc-900 border border-[#262626] rounded-sm py-2 px-3 font-sans text-[13px] text-white placeholder-zinc-700 focus:outline-none focus:border-white focus:ring-1 focus:ring-white transition-all"
          />
        </div>
      </div>

      <!-- Footer -->
      <div class="flex items-center justify-end gap-3 p-5 border-t border-[#262626]">
        <button
          type="button"
          onclick={onClose}
          class="px-4 py-2 font-mono text-[11px] uppercase tracking-wider text-[#bfc9c4] hover:text-white transition-colors cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="button"
          onclick={handleSave}
          disabled={isSaving}
          class="bg-[#f38020] text-[#002019] hover:bg-white hover:text-black font-mono text-[11px] font-bold uppercase tracking-widest py-2 px-5 rounded-sm flex items-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
        >
          {#if isSaving}
            <span class="material-symbols-outlined text-[16px] animate-spin">progress_activity</span>
            Saving…
          {:else}
            Save Changes
          {/if}
        </button>
      </div>
    </div>
  </div>
{/if}
