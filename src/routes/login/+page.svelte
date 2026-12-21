<script lang="ts">
  import { auth, normalizeBlueskyHandle } from '$lib/atproto/auth.svelte';
  import { goto } from '$app/navigation';
  import { onMount } from 'svelte';
  import { page } from '$app/state';
  import { safeGameReturn, rememberGameReturn, readGameReturn, clearGameReturn } from '$lib/loginReturn';
  import { hasOAuthCallback, signInErrorMessage } from '$lib/oauthUi';

  let handle = $state('');
  let isConnecting = $state(false);
  let errorMessage = $state('');
  // Capture the callback before the OAuth client removes its URL parameters.
  let isReturningFromBluesky = $state(
    auth.isOAuthCallback || hasOAuthCallback(page.url.search, typeof window !== 'undefined' ? window.location.hash : '')
  );
  let isFinishingSignIn = $state(isReturningFromBluesky);
  const selectedGameReturn = safeGameReturn(page.url.searchParams.get('next'));

  onMount(async () => {
    if (!isReturningFromBluesky && !selectedGameReturn) clearGameReturn();
    rememberGameReturn(selectedGameReturn);
    await auth.restorePromise;

    if (auth.user?.authenticated) {
      try {
        await goto(selectedGameReturn || readGameReturn() || '/');
        clearGameReturn();
      } catch {
        errorMessage = 'You’re signed in, but Skylog could not open the home page. Please refresh to continue.';
        isFinishingSignIn = false;
      }
      return;
    }

    if (isReturningFromBluesky) {
      errorMessage = 'Bluesky sign-in did not complete. Please try again.';
    }
    isFinishingSignIn = false;
  });

  async function handleLogin(e: SubmitEvent) {
    e.preventDefault();
    if (!handle.trim()) return;

    isConnecting = true;
    errorMessage = '';

    try {
      rememberGameReturn(selectedGameReturn);
      await auth.login(handle.trim());
    } catch (err: any) {
      errorMessage = signInErrorMessage(err, normalizeBlueskyHandle(handle));
      isConnecting = false;
    }
  }
</script>

<svelte:head>
  <title>Sign In | skylog</title>
  <meta name="description" content="Sign in to your skylog profile using your Bluesky handle to log games, write reviews, and join lobbies." />
</svelte:head>

{#if isFinishingSignIn || isConnecting}
  <div class="fixed inset-0 z-[100] flex min-h-dvh items-center justify-center bg-[var(--color-base-bg)] px-6" role="status" aria-live="polite" aria-busy="true">
    <div class="flex w-full max-w-sm flex-col items-center gap-6 text-center">
      <img src="/brand/skylog-logo.png" alt="Skylog" class="h-auto w-40 -skew-y-[8deg]" />
      <div class="h-10 w-10 animate-spin rounded-full border-[3px] border-[var(--color-border)] border-t-[var(--color-accent)] motion-reduce:animate-none" aria-hidden="true"></div>
      <div class="space-y-2">
        <h1 class="text-2xl font-semibold tracking-tight">{isFinishingSignIn ? 'Welcome to Skylog' : 'Connecting to Bluesky'}</h1>
        <p class="text-sm leading-relaxed text-[var(--color-text-secondary)]">{isFinishingSignIn ? 'Finishing your sign-in. You’ll be ready to explore in a moment.' : 'Taking you to Bluesky to sign in securely…'}</p>
      </div>
    </div>
  </div>
{:else}
<div class="mx-auto flex min-h-[65vh] max-w-5xl items-center py-8 sm:py-12 lg:py-16">
  <div class="grid w-full items-center gap-8 lg:grid-cols-2 lg:gap-16">
    <section class="min-w-0 space-y-5" aria-labelledby="welcome-title">
      <h1 id="welcome-title" class="text-4xl font-bold leading-tight tracking-tight sm:text-5xl">Your games.<br />Your story.</h1>
      <p class="max-w-md text-base leading-relaxed text-[var(--color-text-secondary)]">Sign in to log your games, write reviews, join game chats, and create lobbies.</p>
      <div class="space-y-3 border-t border-[var(--color-border)] pt-5">
        <div class="flex items-start gap-3">
          <svg class="mt-0.5 shrink-0 text-[#0085ff]" aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>
          <p class="text-sm leading-relaxed text-[var(--color-text-secondary)]"><strong class="font-semibold text-[var(--color-text-primary)]">Your password stays yours.</strong> Skylog uses OAuth. You sign in through Bluesky, and Skylog never sees your password.</p>
        </div>
        <div class="flex items-start gap-3">
          <svg class="mt-0.5 shrink-0 text-[#0085ff]" aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V3m-4 4 4-4 4 4M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>
          <p class="text-sm leading-relaxed text-[var(--color-text-secondary)]"><strong class="font-semibold text-[var(--color-text-primary)]">Share when you want.</strong> Skylog can post to your Bluesky account when you choose to share.</p>
        </div>
      </div>
    </section>

    <section class="min-w-0 rounded-3xl border border-[var(--color-border)] bg-[var(--color-base-surface)] p-6 shadow-sm sm:p-8" aria-labelledby="connect-title">
      <div class="mb-6 space-y-2">
        <h2 id="connect-title" class="text-2xl font-bold tracking-tight">Try Skylog</h2>
        <p class="text-sm text-[var(--color-text-secondary)]">{selectedGameReturn ? 'Connect with Bluesky to log the game you picked.' : 'Continue with your Bluesky account.'}</p>
      </div>
      {#if errorMessage}
        <div role="alert" class="mb-5 rounded-xl border border-[var(--color-danger)]/25 bg-[var(--color-danger)]/5 p-4 text-sm leading-relaxed text-[var(--color-danger)]">{errorMessage}</div>
      {/if}
      <form onsubmit={handleLogin} class="space-y-5">
        <div class="space-y-2">
          <label for="handle" class="block text-sm font-semibold">Your Bluesky handle</label>
          <input id="handle" type="text" placeholder="yourname.bsky.social" bind:value={handle} disabled={isConnecting || auth.isRestoring} required autocomplete="username" autocapitalize="none" spellcheck="false" class="glass-input min-h-12 w-full rounded-xl px-4 py-3 text-base" />
        </div>
        <button type="submit" disabled={isConnecting || auth.isRestoring || !handle.trim()} class="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#0085ff] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#006fdb] disabled:cursor-not-allowed disabled:opacity-50">
          {#if auth.isRestoring}
            <span class="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white motion-reduce:animate-none" aria-hidden="true"></span>
            Checking your session…
          {:else}
            Continue with Bluesky
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14m-6-6 6 6-6 6" /></svg>
          {/if}
        </button>
      </form>
      <div class="mt-6 space-y-2 border-t border-[var(--color-border)] pt-5 text-center text-sm">
        <p class="text-[var(--color-text-secondary)]">New to Bluesky? <a href="https://bsky.app" target="_blank" rel="noopener noreferrer" class="font-semibold text-[#0085ff] hover:underline">Create an account<span class="sr-only"> (opens in a new tab)</span></a></p>
        <a href="/games/search" class="inline-flex min-h-11 items-center text-[var(--color-text-secondary)] underline underline-offset-4">Keep browsing</a>
      </div>
    </section>
  </div>
</div>
{/if}
