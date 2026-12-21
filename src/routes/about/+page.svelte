<svelte:head>
  <title>About | skylog.social</title>
  <meta name="description" content="About skylog.social, a decentralized game tracker built on the AT Protocol." />
</svelte:head>

<script lang="ts">
  const features = [
    {
      icon: 'videogame_asset',
      title: 'Track Everything',
      text: 'Log your play history, rate games, write reviews, and maintain your backlog. Your gaming journey, organized in one beautiful place.'
    },
    {
      icon: 'public',
      title: 'Decentralized Identity',
      text: 'Built on the AT Protocol (Bluesky). Your account, data, and social graph aren\'t locked into a walled garden. You own your identity.'
    },
    {
      icon: 'diversity_1',
      title: 'Social by Design',
      text: 'Share your logs directly to Bluesky. Discover what your friends are playing and join the conversation without leaving the app.'
    },
    {
      icon: 'shield_person',
      title: 'Privacy Respecting',
      text: 'No invasive trackers, no selling your data to advertisers, and no algorithmic feeds manipulating your attention. Just you and your games.'
    }
  ];
</script>

<div class="mx-auto flex w-full max-w-4xl flex-col gap-6 lg:gap-8 px-4 sm:px-0 pt-6 lg:pt-8">
  
  <!-- Premium Hero -->
  <section class="relative overflow-hidden rounded-2xl bg-[var(--color-base-surface)] border border-[var(--color-border)] shadow-sm py-10 px-6 sm:py-16 sm:px-12 flex flex-col items-center text-center transition-all">
    <div class="absolute inset-0 pointer-events-none bg-gradient-to-b from-[var(--color-base-raised)] to-transparent opacity-50"></div>
    
    <div class="relative z-10 flex flex-col items-center gap-5 max-w-2xl">
      <div class="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[var(--color-base-raised)] border border-[var(--color-border)] shadow-xs font-mono text-[10px] font-bold tracking-[0.15em] uppercase text-[var(--color-text-secondary)]">
        About Skylog
      </div>

      <div class="space-y-4">
        <h1 class="font-sans font-extrabold text-[32px] sm:text-[42px] leading-[1.05] tracking-tight text-[var(--color-text-primary)]">
          Your gaming history.<br />Not a storefront.
        </h1>
        <p class="font-sans text-[15px] sm:text-[16px] leading-relaxed text-[var(--color-text-secondary)] mx-auto max-w-xl">
          Skylog was built because we wanted a calm, decentralized home to track what we play. Not a digital shelf of things to buy, and not an algorithmic feed fighting for attention. Just a clean, permanent record of your gaming life.
        </p>
      </div>
    </div>
  </section>

  <!-- Features Grid -->
  <section class="grid grid-cols-1 md:grid-cols-2 gap-4 lg:gap-6">
    {#each features as feature}
      <div class="rounded-2xl bg-[var(--color-base-surface)] border border-[var(--color-border)] shadow-sm p-6 sm:p-8 flex flex-col gap-4 transition-all hover:border-[var(--color-border-strong)]">
        <div class="w-10 h-10 rounded-xl bg-[var(--color-base-raised)] border border-[var(--color-border)] flex items-center justify-center text-[var(--color-text-primary)]">
          <span class="material-symbols-outlined text-[20px]">{feature.icon}</span>
        </div>
        <div>
          <h3 class="font-sans text-[16px] font-bold tracking-tight text-[var(--color-text-primary)]">{feature.title}</h3>
          <p class="mt-2 text-[14px] leading-relaxed text-[var(--color-text-secondary)]">{feature.text}</p>
        </div>
      </div>
    {/each}
  </section>

  <!-- The AT Protocol Section -->
  <section class="rounded-2xl bg-[var(--color-base-surface)] border border-[var(--color-border)] shadow-sm overflow-hidden flex flex-col md:flex-row items-stretch">
    <div class="md:w-1/3 bg-[var(--color-base-raised)] border-b md:border-b-0 md:border-r border-[var(--color-border)] p-8 flex flex-col justify-center items-start gap-3">
      <span class="material-symbols-outlined text-[32px] text-[var(--color-accent)]">hub</span>
      <h2 class="font-sans text-[20px] font-bold tracking-tight text-[var(--color-text-primary)] leading-tight">Built on open identity.</h2>
    </div>
    <div class="md:w-2/3 p-8 space-y-4">
      <p class="text-[14px] leading-relaxed text-[var(--color-text-secondary)]">
        Skylog runs on the <strong>AT Protocol</strong>, the open social network architecture behind Bluesky. This means your gaming activity is tied to an identity that isn't locked to one specific app or corporate walled garden.
      </p>
      <p class="text-[14px] leading-relaxed text-[var(--color-text-secondary)]">
        When you log a game on Skylog, it's published as a structured record. This lets us build rich game pages, personal timelines, and deep stats. But because it's open, you retain true ownership of your data—you can take it with you wherever the AT Protocol ecosystem goes.
      </p>
    </div>
  </section>

    

  <!-- How to use Skylog (Tutorial) -->
  <section class="space-y-6 lg:space-y-8 my-4">
    <div class="text-center space-y-2">
      <h2 class="font-sans text-[24px] font-bold tracking-tight text-[var(--color-text-primary)]">How to use Skylog</h2>
      <p class="text-[14px] sm:text-[15px] text-[var(--color-text-secondary)]">A quick step-by-step guide to tracking your first game.</p>
    </div>

    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <!-- Step 1 -->
      <div class="rounded-2xl bg-[var(--color-base-surface)] border border-[var(--color-border)] shadow-sm p-6 space-y-4 relative overflow-hidden group transition-all hover:border-[var(--color-border-strong)]">
        <div class="absolute -right-4 -top-4 w-20 h-20 rounded-full bg-indigo-500/5 group-hover:scale-150 transition-transform duration-500"></div>
        <span class="inline-flex items-center justify-center w-8 h-8 rounded-full bg-[var(--color-base-raised)] border border-[var(--color-border)] font-mono text-[12px] font-bold text-[var(--color-text-primary)]">1</span>
        <h3 class="font-sans text-[16px] font-bold tracking-tight text-[var(--color-text-primary)]">Sign in safely</h3>
        <p class="text-[13.5px] leading-relaxed text-[var(--color-text-secondary)]">
          Enter your Bluesky handle (e.g. <code class="bg-[var(--color-base-raised)] px-1.5 py-0.5 rounded border border-[var(--color-border)] text-[11px] font-mono">alice.bsky.social</code>). We use secure OAuth, meaning you never enter your password on our site.
        </p>
      </div>

      <!-- Step 2 -->
      <div class="rounded-2xl bg-[var(--color-base-surface)] border border-[var(--color-border)] shadow-sm p-6 space-y-4 relative overflow-hidden group transition-all hover:border-[var(--color-border-strong)]">
        <div class="absolute -right-4 -top-4 w-20 h-20 rounded-full bg-emerald-500/5 group-hover:scale-150 transition-transform duration-500"></div>
        <span class="inline-flex items-center justify-center w-8 h-8 rounded-full bg-[var(--color-base-raised)] border border-[var(--color-border)] font-mono text-[12px] font-bold text-[var(--color-text-primary)]">2</span>
        <h3 class="font-sans text-[16px] font-bold tracking-tight text-[var(--color-text-primary)]">Find a game</h3>
        <p class="text-[13.5px] leading-relaxed text-[var(--color-text-secondary)]">
          Use the global search bar. Our massive database is powered by IGDB (the Internet Game Database backed by Twitch), so you can find almost anything.
        </p>
      </div>

      <!-- Step 3 -->
      <div class="rounded-2xl bg-[var(--color-base-surface)] border border-[var(--color-border)] shadow-sm p-6 space-y-4 relative overflow-hidden group transition-all hover:border-[var(--color-border-strong)]">
        <div class="absolute -right-4 -top-4 w-20 h-20 rounded-full bg-amber-500/5 group-hover:scale-150 transition-transform duration-500"></div>
        <span class="inline-flex items-center justify-center w-8 h-8 rounded-full bg-[var(--color-base-raised)] border border-[var(--color-border)] font-mono text-[12px] font-bold text-[var(--color-text-primary)]">3</span>
        <h3 class="font-sans text-[16px] font-bold tracking-tight text-[var(--color-text-primary)]">Log your play</h3>
        <p class="text-[13.5px] leading-relaxed text-[var(--color-text-secondary)]">
          Set your status to Playing, Completed, or Dropped. Give it a rating, specify your platform, log your hours, and write a review.
        </p>
      </div>

      <!-- Step 4 -->
      <div class="rounded-2xl bg-[var(--color-base-surface)] border border-[var(--color-border)] shadow-sm p-6 space-y-4 relative overflow-hidden group transition-all hover:border-[var(--color-border-strong)]">
        <div class="absolute -right-4 -top-4 w-20 h-20 rounded-full bg-blue-500/5 group-hover:scale-150 transition-transform duration-500"></div>
        <span class="inline-flex items-center justify-center w-8 h-8 rounded-full bg-[var(--color-base-raised)] border border-[var(--color-border)] font-mono text-[12px] font-bold text-[var(--color-text-primary)]">4</span>
        <h3 class="font-sans text-[16px] font-bold tracking-tight text-[var(--color-text-primary)]">Share (Optional)</h3>
        <p class="text-[13.5px] leading-relaxed text-[var(--color-text-secondary)]">
          Publish a beautiful stats card directly to your Bluesky feed to spark a conversation. Completely optional, entirely under your control.
        </p>
      </div>
    </div>
  </section>

  <!-- The Tech Stack Section -->
  <section class="rounded-2xl bg-[var(--color-base-surface)] border border-[var(--color-border)] shadow-sm overflow-hidden flex flex-col md:flex-row-reverse items-stretch">
    <div class="md:w-1/3 bg-[var(--color-base-raised)] border-b md:border-b-0 md:border-l border-[var(--color-border)] p-8 flex flex-col justify-center items-start gap-3">
      <span class="material-symbols-outlined text-[32px] text-[var(--color-text-secondary)]">code_blocks</span>
      <h2 class="font-sans text-[20px] font-bold tracking-tight text-[var(--color-text-primary)] leading-tight">Modern Tech Stack.</h2>
    </div>
    <div class="md:w-2/3 p-8 space-y-4">
      <p class="text-[14px] leading-relaxed text-[var(--color-text-secondary)]">
        Under the hood, Skylog is engineered for speed and simplicity. The entire frontend and backend are built using <strong>SvelteKit</strong> and <strong>Svelte 5</strong>, providing a lightning-fast, reactive user experience without the heavy JavaScript overhead of traditional SPA frameworks.
      </p>
      <p class="text-[14px] leading-relaxed text-[var(--color-text-secondary)]">
        Our styling is powered by <strong>Tailwind CSS v4</strong>, while our data layer relies on rock-solid <strong>PostgreSQL</strong> databases and <strong>Redis</strong> for aggressive caching. Game metadata is sourced dynamically from the <strong>IGDB API</strong>.
      </p>
    </div>
  </section>

  <!-- ELI5 Section -->
  <section class="rounded-2xl bg-[var(--color-base-surface)] border border-[var(--color-border)] shadow-sm p-8 sm:p-10 space-y-8">
    <div class="text-center space-y-2">
      <h2 class="font-sans text-[22px] font-bold tracking-tight text-[var(--color-text-primary)]">How does it work? (Explain like I'm 5)</h2>
      <p class="text-[14px] sm:text-[15px] text-[var(--color-text-secondary)]">Why being built on the AT Protocol actually matters for you.</p>
    </div>

    <div class="grid grid-cols-1 md:grid-cols-3 gap-6 relative z-0">
      <!-- Connecting Line for desktop -->
      <div class="hidden md:block absolute top-12 left-[10%] w-[80%] h-[2px] bg-[var(--color-border)] -z-10"></div>

      <div class="bg-[var(--color-base-surface)] border border-[var(--color-border)] rounded-xl p-6 space-y-4 shadow-sm text-center">
        <div class="w-10 h-10 rounded-full bg-rose-500/10 text-rose-500 flex items-center justify-center font-bold text-lg border border-rose-500/20 mx-auto">1</div>
        <h3 class="font-sans font-bold text-[var(--color-text-primary)]">The Old Way</h3>
        <p class="text-[13.5px] text-[var(--color-text-secondary)] leading-relaxed">
          Imagine building a Lego castle at a friend's house. When you leave, you can't take it with you. The friend owns the house, so they keep your castle. This is how most apps work today.
        </p>
      </div>

      <div class="bg-[var(--color-base-surface)] border border-[var(--color-border)] rounded-xl p-6 space-y-4 shadow-sm text-center">
        <div class="w-10 h-10 rounded-full bg-blue-500/10 text-blue-500 flex items-center justify-center font-bold text-lg border border-blue-500/20 mx-auto">2</div>
        <h3 class="font-sans font-bold text-[var(--color-text-primary)]">The Magic Backpack</h3>
        <p class="text-[13.5px] text-[var(--color-text-secondary)] leading-relaxed">
          The AT Protocol gives you a magic backpack. Now, when you build a Lego castle, you put it in your backpack. You own it, and you can take it to ANY friend's house to play.
        </p>
      </div>

      <div class="bg-[var(--color-base-surface)] border border-[var(--color-border)] rounded-xl p-6 space-y-4 shadow-sm text-center">
        <div class="w-10 h-10 rounded-full bg-emerald-500/10 text-emerald-500 flex items-center justify-center font-bold text-lg border border-emerald-500/20 mx-auto">3</div>
        <h3 class="font-sans font-bold text-[var(--color-text-primary)]">What it means for games</h3>
        <p class="text-[13.5px] text-[var(--color-text-secondary)] leading-relaxed">
          When you rate a game on Skylog, it goes into your backpack. If Skylog disappears tomorrow, your ratings are still yours. You can just plug your backpack into a different app!
        </p>
      </div>
    </div>
  </section>

  <!-- Contact -->
  <section class="rounded-2xl bg-[var(--color-base-surface)] border border-[var(--color-border)] shadow-sm p-6 sm:p-8 flex flex-col sm:flex-row items-center justify-between gap-6 mb-12">
    <div>
      <h2 class="font-sans text-[18px] font-bold tracking-tight text-[var(--color-text-primary)]">Get in touch</h2>
      <p class="mt-1 text-[14px] text-[var(--color-text-secondary)]">Feedback, questions, or bugs? We'd love to hear from you.</p>
    </div>
    <div class="flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto">
      <a href="mailto:contact@skylog.social" class="w-full sm:w-auto flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--color-base-raised)] border border-[var(--color-border)] text-[13px] font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-base-surface)] transition-all shadow-2xs">
        <span class="material-symbols-outlined text-[18px]">mail</span> Email
      </a>
      <a href="https://bsky.app/profile/skylog-social.bsky.social" target="_blank" rel="noopener noreferrer" class="w-full sm:w-auto flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#0085ff] text-white text-[13px] font-semibold hover:bg-[#0070d6] transition-all shadow-sm">
        Bluesky
      </a>
    </div>
  </section>

</div>
