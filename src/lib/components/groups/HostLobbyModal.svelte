<script lang="ts">
  import { fade, scale } from 'svelte/transition';
  interface Props {
    isOpen: boolean;
    newLobbyTitle: string;
    newLobbyDesc: string;
    newLobbyPlatform: string;
    newLobbyMaxPlayers: number;
    newLobbyMic: boolean;
    newLobbyVoice: string;
    onClose: () => void;
    onCreate: () => void | Promise<void>;
    gamePlatforms?: string[];
  }

  let {
    isOpen,
    newLobbyTitle = $bindable(),
    newLobbyDesc = $bindable(),
    newLobbyPlatform = $bindable(),
    newLobbyMaxPlayers = $bindable(),
    newLobbyMic = $bindable(),
    newLobbyVoice = $bindable(),
    onClose,
    onCreate,
    gamePlatforms = []
  }: Props = $props();
</script>

{#if isOpen}
  <div class="fixed inset-0 bg-black/70 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 z-50" transition:fade={{ duration: 150 }}>
    <div role="dialog" aria-modal="true" aria-labelledby="host-lobby-title" class="w-full max-w-md max-h-[calc(100svh-1.5rem)] overflow-y-auto bg-[#131313] border border-[#262626] rounded-sm p-4 sm:p-6 shadow-2xl space-y-5 text-left relative" transition:scale={{ duration: 150, start: 0.95 }}>
      <div class="flex items-center justify-between border-b border-[#262626] pb-3">
        <div class="space-y-0.5">
          <h2 id="host-lobby-title" class="font-sans font-extrabold text-[16px] text-white tracking-tight uppercase leading-none">Host Lobby Session</h2>
          <span class="block font-mono text-[8.5px] text-[#f38020] uppercase font-semibold">Creating multiplayer squad slots</span>
        </div>
        <button onclick={onClose} class="h-10 w-10 flex items-center justify-center text-[#bfc9c4] hover:text-white rounded-full border border-transparent hover:border-white/10 hover:bg-white/5 transition-all flex-shrink-0 cursor-pointer focus:outline-none" aria-label="Close modal">
          <span class="material-symbols-outlined text-[20px]">close</span>
        </button>
      </div>

      <div class="space-y-4">
        <div class="space-y-1.5">
          <label for="lobby-title" class="block font-mono text-[9px] uppercase tracking-wider text-zinc-500">Lobby Title</label>
          <input id="lobby-title" type="text" bind:value={newLobbyTitle} placeholder="E.g., Co-Op Run, Ranked Plat Grind, Chill leveling..." class="w-full bg-zinc-900 border border-[#262626] rounded-sm py-2 px-3 font-sans text-[12px] text-white focus:outline-none focus:border-[#f38020]" />
        </div>

        <div class="space-y-1.5">
          <label for="lobby-desc" class="block font-mono text-[9px] uppercase tracking-wider text-zinc-500">Description / Details</label>
          <textarea id="lobby-desc" bind:value={newLobbyDesc} placeholder="State your objectives, server region, guidelines, password details, or items needed..." rows="3" class="w-full bg-zinc-900 border border-[#262626] rounded-sm py-2 px-3 font-sans text-[12px] text-white resize-none focus:outline-none focus:border-[#f38020]"></textarea>
        </div>

        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div class="space-y-1.5">
            <label for="lobby-platform" class="block font-mono text-[9px] uppercase tracking-wider text-zinc-500">Platform</label>
            <select id="lobby-platform" bind:value={newLobbyPlatform} class="w-full bg-zinc-900 border border-[#262626] rounded-sm py-2 px-3 font-sans text-[12px] text-white focus:outline-none focus:border-[#f38020]">
              {#if gamePlatforms && gamePlatforms.length > 0}
                {#each gamePlatforms as platform}
                  <option value={platform}>{platform}</option>
                {/each}
              {:else}
                <option value="PC">PC</option>
                <option value="PC/Console">PC/Console</option>
                <option value="PS5">PlayStation 5</option>
                <option value="Xbox Series">Xbox Series</option>
                <option value="Nintendo Switch">Switch</option>
              {/if}
            </select>
          </div>

          <div class="space-y-1.5">
            <label for="lobby-max-players" class="block font-mono text-[9px] uppercase tracking-wider text-zinc-500">Max Players</label>
            <input id="lobby-max-players" type="number" bind:value={newLobbyMaxPlayers} min="2" max="16" class="w-full bg-zinc-900 border border-[#262626] rounded-sm py-2 px-3 font-sans text-[12px] text-white focus:outline-none focus:border-[#f38020]" />
          </div>
        </div>

        <div class="space-y-4 pt-2 border-t border-[#262626]/40">
          <label class="flex items-center gap-2 cursor-pointer font-mono text-[10px] text-zinc-400 hover:text-white select-none">
            <input type="checkbox" bind:checked={newLobbyMic} class="accent-[#f38020] border-[#262626] rounded bg-zinc-900 w-4 h-4" />
            Comms Mic Required
          </label>

          <div class="space-y-1.5">
            <label for="lobby-voice" class="block font-mono text-[9px] uppercase tracking-wider text-zinc-500">Voice Comms / Discord Link (Optional)</label>
            <input id="lobby-voice" type="text" bind:value={newLobbyVoice} placeholder="https://discord.gg/your-guild" class="w-full bg-zinc-900 border border-[#262626] rounded-sm py-2 px-3 font-sans text-[12px] text-white focus:outline-none focus:border-[#f38020]" />
          </div>
        </div>
      </div>

      <div class="flex justify-end gap-3 pt-3 border-t border-[#262626] mt-2">
        <button onclick={onClose} class="border border-[#262626] hover:border-zinc-500 text-zinc-400 hover:text-white font-mono text-[10px] font-bold uppercase tracking-wider px-4 py-2 rounded-sm">Cancel</button>
        <button onclick={onCreate} class="bg-[#f38020] text-[#002019] hover:bg-white font-mono text-[10px] font-bold uppercase tracking-wider px-4 py-2 rounded-sm">Host Lobby</button>
      </div>
    </div>
  </div>
{/if}
