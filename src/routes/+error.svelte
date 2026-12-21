<script lang="ts">
  import { page } from '$app/state';
</script>

<svelte:head>
  <title>Error {page.status} | skylog</title>
</svelte:head>

<main id="main-content" class="flex-1 flex flex-col items-center justify-center px-4 py-16 text-center max-w-md mx-auto">
  <div class="space-y-6">
    <div class="inline-flex items-center justify-center w-16 h-16 rounded-full bg-rose-500/10 border border-rose-500/20 text-rose-400 mb-2">
      <span class="material-symbols-outlined text-[32px]">warning</span>
    </div>
    
    <div class="space-y-2">
      <h1 class="text-2xl font-semibold tracking-tight text-white uppercase font-mono">
        Error {page.status}
      </h1>
      <p class="text-[13px] text-[#bfc9c4]/70 leading-relaxed font-sans">
        {page.error?.message || "Something went wrong on our end. Please try again later."}
      </p>
    </div>

    <div class="pt-4">
      <a
        href="/"
        class="inline-flex items-center gap-2 rounded-sm bg-white/5 border border-white/10 px-4 py-2 font-mono text-[11px] uppercase tracking-wider text-[#bfc9c4] transition-all hover:bg-white/8 hover:text-white"
      >
        <span class="material-symbols-outlined text-[14px]">home</span>
        Back to Feed
      </a>
    </div>
  </div>
</main>
