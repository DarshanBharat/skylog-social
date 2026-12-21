<script lang="ts">
  import { fade, scale } from 'svelte/transition';
  import { auth } from '$lib/atproto/auth.svelte';
  interface Props {
    selectedLobby: any | null;
    selectedLobbyKey: string;
    lobbyChatScrollContainer?: HTMLDivElement | null;
    lobbyChatText: string;
    lobbyReplyTarget: any | null;
    isLobbyMessageSpoiler: boolean;
    isUserReadyInLobby: boolean;
    revealedChatSpoilers: Set<string>;
    pendingAdminDeleteKey: string;
    isAdmin: boolean;
    onClose: () => void;
    onLeave: () => void | Promise<void>;
    onToggleReady: () => void | Promise<void>;
    onDeleteLobby: (key: string) => void | Promise<void>;
    onDeleteLobbyMessage: (key: string, messageId: string) => void | Promise<void>;
    onReplySelect: (message: any | null) => void;
    onSendLobbyMessage: () => void | Promise<void>;
    onToggleSpoilerReveal: (id: string) => void;
    onScrollToMessage: (id: string) => void;
    findLobbyReplyMessage: (id: string) => any;
    getReplyPreviewText: (message: any) => string;
    onReportMessage: (message: any) => void;
  }

  let {
    selectedLobby,
    selectedLobbyKey,
    lobbyChatScrollContainer = $bindable(),
    lobbyChatText = $bindable(),
    lobbyReplyTarget = $bindable(),
    isLobbyMessageSpoiler = $bindable(),
    isUserReadyInLobby,
    revealedChatSpoilers,
    pendingAdminDeleteKey,
    isAdmin,
    onClose,
    onLeave,
    onToggleReady,
    onDeleteLobby,
    onDeleteLobbyMessage,
    onReplySelect,
    onSendLobbyMessage,
    onToggleSpoilerReveal,
    onScrollToMessage,
    findLobbyReplyMessage,
    getReplyPreviewText,
    onReportMessage
  }: Props = $props();
</script>

{#if selectedLobby}
  <div class="fixed inset-0 bg-black/70 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 z-50" transition:fade={{ duration: 150 }}>
    <div role="dialog" aria-modal="true" aria-labelledby="group-lobby-title" class="w-full max-w-2xl max-h-[calc(100svh-1.5rem)] overflow-y-auto bg-[#131313] border border-[#262626] rounded-sm p-4 sm:p-6 shadow-2xl space-y-6 text-left relative" transition:scale={{ duration: 150, start: 0.95 }}>
      <div class="flex items-start justify-between gap-4 border-b border-[#262626] pb-4">
        <div class="space-y-1">
          <span class="font-mono text-purple-400 text-[9px] uppercase tracking-widest font-semibold bg-purple-500/10 px-2 py-0.5 rounded-sm border border-purple-500/20">Active Party Lobby</span>
          <h2 id="group-lobby-title" class="font-sans font-extrabold text-[22px] text-white tracking-tight uppercase leading-tight">{selectedLobby.title}</h2>
          <span class="block font-mono text-[10px] text-zinc-400 font-semibold">{selectedLobby.gameTitle} ({selectedLobby.platform})</span>
        </div>
        <div class="flex items-center gap-2">
          {#if isAdmin}
            <button onclick={() => onDeleteLobby(selectedLobbyKey)} disabled={pendingAdminDeleteKey === `lobby:${selectedLobbyKey}`} class="flex items-center justify-center h-9 w-9 border border-rose-500/30 hover:border-rose-400/50 text-rose-300 hover:text-white rounded bg-[#131313] transition-all cursor-pointer disabled:opacity-50" title="Delete Lobby">
              <span class="material-symbols-outlined text-[18px]">delete_forever</span>
            </button>
          {/if}
          <button onclick={onLeave} class="flex items-center justify-center h-9 w-9 border border-[#262626] hover:border-red-500/40 text-zinc-400 hover:text-red-400 rounded bg-[#131313] transition-all cursor-pointer" title="Leave/Close Lobby">
            <span class="material-symbols-outlined text-[18px]">logout</span>
          </button>
          <button onclick={onClose} class="flex items-center justify-center h-9 w-9 border border-[#262626] hover:border-white text-zinc-400 hover:text-white rounded bg-[#131313] transition-all cursor-pointer" title="Close Panel">
            <span class="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
        <div class="space-y-4">
          <div class="flex items-center justify-between border-b border-[#262626]/40 pb-2">
            <span class="font-mono text-zinc-400 text-[10px] uppercase font-bold tracking-wider">Party Members</span>
            <span class="font-mono text-zinc-500 text-[9px]">{selectedLobby.currentPlayers}/{selectedLobby.maxPlayers} Slots</span>
          </div>
          <div class="space-y-2">
            {#each selectedLobby.members as member}
              <div class="rounded-sm border border-[#262626] bg-[#131313] px-3 py-2.5 flex items-center justify-between gap-3">
                <div class="flex items-center gap-2.5 min-w-0">
                  {#if member.handle}
                    <a href="/profile/{member.handle}" class="hover:opacity-80 transition-opacity shrink-0">
                      <img src={member.avatar} alt={member.name} class="w-7 h-7 rounded-full object-cover border border-[#262626]" />
                    </a>
                  {:else}
                    <img src={member.avatar} alt={member.name} class="w-7 h-7 rounded-full object-cover border border-[#262626] shrink-0" />
                  {/if}
                  <div class="min-w-0">
                    <span class="block font-sans text-[11.5px] font-bold text-white truncate leading-tight">
                      {#if member.handle}
                        <a href="/profile/{member.handle}" class="hover:text-purple-400 hover:underline transition-colors">{member.name}</a>
                      {:else}
                        {member.name}
                      {/if}
                      {#if member.isHost}
                        <span class="text-purple-400 font-mono text-[8px] uppercase tracking-wider font-semibold ml-1">Host</span>
                      {/if}
                    </span>
                  </div>
                </div>
                <div class="flex items-center gap-2">
                  {#if member.isReady}
                    <span class="font-mono text-[8.5px] text-emerald-400 font-bold uppercase tracking-wider bg-emerald-500/10 px-2 py-0.5 rounded-sm border border-emerald-500/20">Ready</span>
                  {:else}
                    <span class="font-mono text-[8.5px] text-amber-500 font-bold uppercase tracking-wider bg-amber-500/10 px-2 py-0.5 rounded-sm border border-amber-500/20">Waiting</span>
                  {/if}
                </div>
              </div>
            {/each}
            {#each Array(selectedLobby.maxPlayers - selectedLobby.currentPlayers) as _}
              <div class="rounded-sm border border-dashed border-[#262626] bg-transparent p-3 flex items-center justify-center font-mono text-[9.5px] text-zinc-700">Empty Slot - LFG</div>
            {/each}
          </div>
          <div class="rounded-sm border border-[#262626]/60 bg-[#131313]/60 p-3 space-y-1">
            <span class="block font-mono text-[8.5px] uppercase tracking-wider text-zinc-600">Lobby Notes</span>
            <p class="font-sans text-[11px] text-zinc-400 leading-relaxed">{selectedLobby.description}</p>
          </div>
        </div>

        <div class="flex flex-col h-[42vh] rounded-sm border border-[#262626] bg-[#131313] overflow-hidden">
          <div class="bg-[#1a1a1a] border-b border-[#262626] p-2.5 flex flex-wrap items-center justify-between gap-2">
            <span class="font-mono text-zinc-400 text-[9px] uppercase font-bold tracking-wider">Party Coordinate Chat</span>
            {#if selectedLobby.voiceLink}
              <a href={selectedLobby.voiceLink} target="_blank" rel="noopener noreferrer" class="font-mono text-indigo-400 text-[8.5px] uppercase tracking-wider hover:text-white font-bold bg-indigo-500/10 px-2 py-0.5 rounded-sm border border-indigo-500/20 flex items-center gap-1.5 shrink-0">
                <span class="material-symbols-outlined text-[10px]">settings_phone</span>
                Voice Comms
              </a>
            {/if}
          </div>

          <div bind:this={lobbyChatScrollContainer} class="flex-grow overflow-y-auto p-3 space-y-3">
            {#each selectedLobby.lobbyChat as msg}
              <div id={`lobby-chat-message-${msg.id}`} class="group/message flex gap-2.5 items-start text-left scroll-mt-16" in:fade={{ duration: 150 }}>
                {#if msg.handle}
                  <a href="/profile/{msg.handle}" class="hover:opacity-80 transition-opacity shrink-0 mt-0.5">
                    <img src={msg.avatar} alt={msg.username} class="w-6 h-6 rounded-full border border-[#262626] object-cover" />
                  </a>
                {:else}
                  <img src={msg.avatar} alt={msg.username} class="w-6 h-6 rounded-full border border-[#262626] object-cover shrink-0 mt-0.5" />
                {/if}
                <div class="space-y-1 max-w-[80%]">
                  <div class="flex items-baseline gap-1.5">
                    {#if msg.handle}
                      <a href="/profile/{msg.handle}" class="font-sans text-[10px] font-bold hover:text-purple-400 hover:underline transition-colors {msg.isUser ? 'text-[#f38020]' : 'text-white'}">{msg.username}</a>
                    {:else}
                      <span class="font-sans text-[10px] font-bold {msg.isUser ? 'text-[#f38020]' : 'text-white'}">{msg.username}</span>
                    {/if}
                    <span class="font-mono text-[7.5px] text-zinc-500">{msg.timestamp}</span>
                  </div>
                  <div class="rounded-sm p-2 font-sans text-[11px] leading-relaxed text-[#e5e2e1] {msg.isUser ? 'bg-purple-950/20 border border-purple-500/20' : 'bg-[#1a1a1a] border border-[#262626]/40'}">
                    {#if msg.replyTo}
                      {@const replyTo = msg.replyTo}
                      {@const repliedMessage = findLobbyReplyMessage(replyTo.id)}
                      <button type="button" onclick={() => onScrollToMessage(replyTo.id)} class="mb-1.5 block w-full rounded-sm border-l-2 border-[#f38020] bg-black/25 px-2 py-1 text-left transition-colors hover:bg-black/40">
                        <span class="block font-mono text-[7.5px] uppercase tracking-wider text-[#f38020]">Replying to {replyTo.username}</span>
                        <span class="block truncate text-[9.5px] leading-snug text-zinc-400">{repliedMessage ? getReplyPreviewText(repliedMessage) : getReplyPreviewText(replyTo)}</span>
                      </button>
                    {/if}
                    {#if msg.isSpoiler && !revealedChatSpoilers.has(msg.id)}
                      <button type="button" onclick={() => onToggleSpoilerReveal(msg.id)} class="flex w-full items-center gap-1.5 rounded-sm border border-amber-500/25 bg-amber-500/10 px-2 py-1 text-left font-mono text-[9px] uppercase tracking-wider text-amber-300">
                        <span class="material-symbols-outlined text-[13px]">visibility_off</span>
                        Spoiler. Tap to reveal.
                      </button>
                    {:else}
                      {msg.text}
                    {/if}
                  </div>
                </div>
                <button type="button" onclick={() => onReplySelect(msg)} class="mt-6 flex h-6 w-6 items-center justify-center rounded-sm border border-[#262626] bg-[#101010] text-zinc-500 opacity-0 transition-all hover:border-purple-500/50 hover:text-white group-hover/message:opacity-100 focus:opacity-100" title="Reply" aria-label={`Reply to ${msg.username}`}>
                  <span class="material-symbols-outlined text-[14px]">reply</span>
                </button>
                {#if !auth.user || auth.user.handle !== msg.handle}
                  <button type="button" onclick={() => onReportMessage(msg)} class="mt-6 flex h-6 w-6 items-center justify-center rounded-sm border border-[#262626] bg-[#101010] text-zinc-500 opacity-0 transition-all hover:border-rose-500/50 hover:text-rose-400 group-hover/message:opacity-100 focus:opacity-100" title="Report Message" aria-label={`Report message by ${msg.username}`}>
                    <span class="material-symbols-outlined text-[14px]">flag</span>
                  </button>
                {/if}
                {#if isAdmin}
                  <button type="button" onclick={() => onDeleteLobbyMessage(selectedLobbyKey, msg.id)} disabled={pendingAdminDeleteKey === `lobby-message:${selectedLobbyKey}:${msg.id}`} class="mt-6 flex h-6 min-w-[4.5rem] items-center justify-center rounded-sm border border-rose-500/25 bg-rose-500/10 px-2 text-[8px] font-mono uppercase tracking-[0.16em] text-rose-300 opacity-0 transition-all hover:border-rose-400/50 hover:text-white group-hover/message:opacity-100 focus:opacity-100 disabled:opacity-50">
                    {pendingAdminDeleteKey === `lobby-message:${selectedLobbyKey}:${msg.id}` ? 'Deleting' : 'Delete'}
                  </button>
                {/if}
              </div>
            {/each}
          </div>

          <div class="p-2 bg-[#1a1a1a] border-t border-[#262626]">
            {#if lobbyReplyTarget}
              <div class="mb-2 flex items-center justify-between gap-2 rounded-sm border border-purple-500/20 bg-purple-950/20 px-2.5 py-1.5">
                <div class="min-w-0 border-l-2 border-[#f38020] pl-2">
                  <span class="block font-mono text-[7.5px] uppercase tracking-wider text-[#f38020]">Replying to {lobbyReplyTarget.username}</span>
                  <span class="block truncate font-sans text-[10px] text-zinc-400">{getReplyPreviewText(lobbyReplyTarget)}</span>
                </div>
                <button type="button" onclick={() => onReplySelect(null)} class="flex h-6 w-6 shrink-0 items-center justify-center rounded-sm text-zinc-500 transition-colors hover:bg-white/5 hover:text-white" title="Cancel reply" aria-label="Cancel reply">
                  <span class="material-symbols-outlined text-[15px]">close</span>
                </button>
              </div>
            {/if}
            <form onsubmit={(e) => { e.preventDefault(); onSendLobbyMessage(); }} class="flex gap-2">
              <input type="text" bind:value={lobbyChatText} placeholder="Coordinate comms..." class="min-w-0 flex-grow bg-zinc-900 border border-[#262626] rounded-sm py-1.5 px-2.5 font-sans text-[11.5px] text-white focus:outline-none focus:border-purple-500" />
              <button type="submit" disabled={!lobbyChatText.trim()} class="bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white font-mono text-[9px] font-bold uppercase tracking-wider px-3.5 rounded-sm cursor-pointer">Send</button>
            </form>
            <label class="mt-2 flex items-center gap-2 font-mono text-[8.5px] uppercase tracking-wider text-zinc-500">
              <input type="checkbox" bind:checked={isLobbyMessageSpoiler} class="accent-[#f38020]" />
              Mark as spoiler
            </label>
          </div>
        </div>
      </div>

      <div class="flex items-center justify-between border-t border-[#262626] pt-4 flex-wrap gap-4 mt-2">
        <label class="flex items-center gap-2 cursor-pointer font-mono text-[10.5px] text-zinc-400 hover:text-white shrink-0 select-none">
          <input type="checkbox" checked={isUserReadyInLobby} onchange={onToggleReady} class="accent-[#f38020] border-[#262626] rounded bg-zinc-900 w-4.5 h-4.5" />
          I'm Ready to Start
        </label>
        <button onclick={onClose} class="bg-purple-600 hover:bg-purple-500 text-white font-mono text-[9.5px] font-bold uppercase tracking-wider px-5 py-2.5 rounded-sm cursor-pointer transition-colors shrink-0">Confirm Party Setup</button>
      </div>
    </div>
  </div>
{/if}
