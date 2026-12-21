<svelte:head>
  <title>Privacy Policy | skylog.social</title>
  <meta name="description" content="Privacy Policy for skylog.social" />
</svelte:head>

<div class="mx-auto flex w-full max-w-4xl flex-col gap-6 lg:gap-8 px-4 sm:px-0 pt-6 lg:pt-8 mb-16">
  
  <!-- Premium Hero -->
  <section class="relative overflow-hidden rounded-2xl bg-[var(--color-base-surface)] border border-[var(--color-border)] shadow-sm py-10 px-6 sm:py-16 sm:px-12 flex flex-col items-center text-center transition-all">
    <div class="absolute inset-0 pointer-events-none bg-gradient-to-b from-[var(--color-base-raised)] to-transparent opacity-50"></div>
    
    <div class="relative z-10 flex flex-col items-center gap-5 max-w-2xl">
      <div class="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[var(--color-base-raised)] border border-[var(--color-border)] shadow-xs font-mono text-[10px] font-bold tracking-[0.15em] uppercase text-[var(--color-text-secondary)]">
        Legal & Data
      </div>

      <div class="space-y-4">
        <h1 class="font-sans font-extrabold text-[32px] sm:text-[42px] leading-[1.05] tracking-tight text-[var(--color-text-primary)]">
          Privacy Policy
        </h1>
        <p class="font-sans text-[15px] sm:text-[16px] leading-relaxed text-[var(--color-text-secondary)] mx-auto max-w-xl">
          We believe privacy is a fundamental right. Skylog is built to be transparent about what data is collected, where it goes, and how you retain ownership of it.
        </p>
      </div>
    </div>
  </section>

  <!-- Privacy Policy Content -->
  <div class="flex flex-col gap-6">

    <section class="rounded-2xl bg-[var(--color-base-surface)] border border-[var(--color-border)] shadow-sm p-6 sm:p-8 space-y-4">
      <h2 class="font-sans text-[20px] font-bold tracking-tight text-[var(--color-text-primary)] border-b border-[var(--color-border)] pb-3">1. Public Data on the AT Protocol</h2>
      <p class="text-[14px] leading-relaxed text-[var(--color-text-secondary)]">
        Skylog is an open client built on the decentralized <strong>AT Protocol</strong>. When you log a game, rate it, or write a review using your authenticated account, you are creating a public record that is broadcast to the open network.
      </p>
      <p class="text-[14px] leading-relaxed text-[var(--color-text-secondary)]">
        Any data you post through Skylog (excluding your session tokens) is intended to be public and can be viewed, crawled, and archived by other clients and users on the AT Protocol (like Bluesky). Please do not publish sensitive or personal information.
      </p>
    </section>

    <section class="rounded-2xl bg-[var(--color-base-surface)] border border-[var(--color-border)] shadow-sm p-6 sm:p-8 space-y-4">
      <h2 class="font-sans text-[20px] font-bold tracking-tight text-[var(--color-text-primary)] border-b border-[var(--color-border)] pb-3">2. No Ads, No Selling Data</h2>
      <p class="text-[14px] leading-relaxed text-[var(--color-text-secondary)]">
        Skylog does not display advertisements, does not build user profiles for targeting, and will <strong>never sell your data</strong> to data brokers or third parties. We are a community-focused tool, not an advertising platform.
      </p>
    </section>

    <section class="rounded-2xl bg-[var(--color-base-surface)] border border-[var(--color-border)] shadow-sm p-6 sm:p-8 space-y-4">
      <h2 class="font-sans text-[20px] font-bold tracking-tight text-[var(--color-text-primary)] border-b border-[var(--color-border)] pb-3">3. Analytics & Cookies</h2>
      <p class="text-[14px] leading-relaxed text-[var(--color-text-secondary)]">
        We use <strong>self-hosted Umami</strong> to measure page views, visits, referral sources, approximate location, browser and device types, and page performance. Analytics data is stored on our server. The tracker does not set analytics cookies. We do not attach signed-in user IDs, passwords, or OAuth credentials to analytics events. URL query strings and fragments are excluded, and we respect your browser’s Do Not Track setting.
      </p>
      <p class="text-[14px] leading-relaxed text-[var(--color-text-secondary)]">
        Skylog uses an encrypted session cookie for its server features. On the hosted HTTPS site, it is Secure, HttpOnly, and SameSite=Lax. Local development over HTTP is an exception to the Secure flag.
      </p>
      <p class="text-[14px] leading-relaxed text-[var(--color-text-secondary)]">
        Sign-in uses the AT Protocol browser OAuth client. It stores OAuth session credentials and proof-of-possession keys in your browser’s IndexedDB. Skylog also caches public profile information in localStorage; access and refresh tokens are not included in that profile cache. The HttpOnly cookie does not protect credentials stored in IndexedDB.
      </p>
    </section>

    <section class="rounded-2xl bg-[var(--color-base-surface)] border border-[var(--color-border)] shadow-sm p-6 sm:p-8 space-y-4">
      <h2 class="font-sans text-[20px] font-bold tracking-tight text-[var(--color-text-primary)] border-b border-[var(--color-border)] pb-3">4. Data Deletion</h2>
      <p class="text-[14px] leading-relaxed text-[var(--color-text-secondary)]">
        You can edit or delete your logs and reviews through Skylog. Deleting a record removes it from your AT Protocol repository, but copies already collected by other public clients or archives may remain. To revoke Skylog’s access, revoke its OAuth connection through your account provider’s authorization settings. Skylog uses OAuth rather than an App Password.
      </p>
    </section>

    <section class="rounded-2xl bg-[var(--color-base-surface)] border border-[var(--color-border)] shadow-sm p-6 sm:p-8 space-y-4">
      <h2 class="font-sans text-[20px] font-bold tracking-tight text-[var(--color-text-primary)] border-b border-[var(--color-border)] pb-3">5. Contact</h2>
      <p class="text-[14px] leading-relaxed text-[var(--color-text-secondary)]">
        If you have any questions or concerns regarding this Privacy Policy, please contact us at <a href="mailto:contact@skylog.social" class="text-[#0085ff] hover:underline">contact@skylog.social</a>.
      </p>
    </section>

  </div>

</div>
