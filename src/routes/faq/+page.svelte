<svelte:head>
  <title>FAQ | skylog.social</title>
  <meta name="description" content="Frequently asked questions about Skylog, the decentralized game tracker." />
</svelte:head>

<script lang="ts">
  type FaqGroup = {
    category: string;
    icon: string;
    items: { question: string; answer: string }[];
  };

  const faqData: FaqGroup[] = [
    {
      category: 'Getting Started',
      icon: 'rocket_launch',
      items: [
        {
          question: 'What exactly is Skylog?',
          answer: 'Skylog is a decentralized platform to log your gaming history, rate games, write reviews, and maintain your backlog. Think of it as a calm, personal diary for everything you play, seamlessly connected to your Bluesky network.'
        },
        {
          question: 'Do I need a Bluesky account to use this?',
          answer: 'You can browse public logs and game pages without an account. However, to create your own logs, rate games, or interact with others, you\'ll need to sign in using your Bluesky account.'
        },
        {
          question: 'How do I sign in safely?',
          answer: 'To sign in, just enter your Bluesky handle (like alice.bsky.social or your custom domain). Skylog uses official AT Protocol OAuth, which means you securely authenticate directly through Bluesky—you never enter your password on our site.'
        },
        {
          question: 'Is Skylog free to use?',
          answer: 'Yes! Skylog is completely free. There are no premium subscription tiers, no paywalls for basic tracking features, and no ads cluttering up the interface.'
        }
      ]
    },
    {
      category: 'Privacy & Ownership',
      icon: 'lock',
      items: [
        {
          question: 'Are my game logs public?',
          answer: 'Yes. Because Skylog is built on the open AT Protocol, any game log or review you create is published publicly to the network. Do not log anything you wouldn\'t want others to see on a public social feed.'
        },
        {
          question: 'What happens to my data if Skylog shuts down?',
          answer: 'That is the beauty of the AT Protocol. Your logs are tied to your decentralized identity, not our servers. If Skylog ever goes away, your data remains intact on the network, and any compatible app can read and display your gaming history.'
        },
        {
          question: 'Do you sell my data or track me?',
          answer: 'Absolutely not. We use a privacy-friendly, self-hosted analytics tool (Umami) just to see basic aggregated page views. We do not use tracking cookies, we do not build advertising profiles, and we never sell your data.'
        }
      ]
    },
    {
      category: 'Features & Data',
      icon: 'database',
      items: [
        {
          question: 'Does Skylog post automatically to my Bluesky account?',
          answer: 'No, nothing is posted to your social feed without your permission. Skylog has a feature that allows you to share a "stats post" detailing your gaming activity directly to your Bluesky feed, but this is completely optional and triggered manually.'
        },
        {
          question: 'Where do you get your game data?',
          answer: 'Our game database is powered by IGDB (Internet Game Database), which is backed by Twitch. If a game\'s cover art, release date, or platforms seem incorrect or missing, it\'s because the upstream data at IGDB needs an update.'
        },
        {
          question: 'Can I edit or delete my logs?',
          answer: 'Of course. You can edit your ratings, reviews, or play status at any time, or completely delete a log if you change your mind. Deletions are synced across the AT Protocol network.'
        },
        {
          question: 'Why not just post about games directly on Bluesky?',
          answer: 'You totally can! But Skylog creates structured records. By separating the rating, platform, and status from the text review, we can build rich profile pages, personal stats, and dedicated game hubs that a plain text feed simply cannot support.'
        }
      ]
    },
    {
      category: 'Technology & Stack',
      icon: 'terminal',
      items: [
        {
          question: 'What is the tech stack behind Skylog?',
          answer: 'Skylog is built using SvelteKit and Svelte 5 for an incredibly fast and reactive user interface. It is styled entirely with Tailwind CSS v4. On the backend, we use PostgreSQL for robust relational data storage and Redis for high-speed caching.'
        },
        {
          question: 'How does it connect to Bluesky?',
          answer: 'We use the official @atproto/api packages to authenticate users via OAuth and manage PDS (Personal Data Server) repository records. When you log a game, Skylog writes a custom record type directly to your AT Protocol repository.'
        }
      ]
    }
  ];
</script>

<div class="mx-auto flex w-full max-w-4xl flex-col gap-8 px-4 sm:px-0 pt-6 lg:pt-8">

  <!-- Premium Hero -->
  <section class="relative overflow-hidden rounded-2xl bg-[var(--color-base-surface)] border border-[var(--color-border)] shadow-sm py-10 px-6 sm:py-16 sm:px-12 flex flex-col items-center text-center transition-all">
    <div class="absolute inset-0 pointer-events-none bg-gradient-to-b from-[var(--color-base-raised)] to-transparent opacity-50"></div>
    
    <div class="relative z-10 flex flex-col items-center gap-5 max-w-2xl">
      <div class="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[var(--color-base-raised)] border border-[var(--color-border)] shadow-xs font-mono text-[10px] font-bold tracking-[0.15em] uppercase text-[var(--color-text-secondary)]">
        Help Center
      </div>

      <div class="space-y-3">
        <h1 class="font-sans font-extrabold text-[32px] sm:text-[42px] leading-[1.05] tracking-tight text-[var(--color-text-primary)]">
          Frequently Asked Questions
        </h1>
        <p class="font-sans text-[15px] sm:text-[16px] leading-relaxed text-[var(--color-text-secondary)] mx-auto max-w-lg">
          Everything you need to know about how Skylog works, data ownership, and the AT Protocol.
        </p>
      </div>
    </div>
  </section>

  <!-- FAQ Content -->
  <div class="flex flex-col gap-10 mb-16">
    {#each faqData as group}
      <section class="flex flex-col md:flex-row gap-6 md:gap-10">
        <!-- Category Header -->
        <div class="md:w-1/3 shrink-0">
          <div class="sticky top-24 flex items-center gap-3 md:flex-col md:items-start md:gap-4">
            <div class="w-10 h-10 rounded-xl bg-[var(--color-base-surface)] border border-[var(--color-border)] shadow-sm flex items-center justify-center text-[var(--color-text-primary)]">
              <span class="material-symbols-outlined text-[20px]">{group.icon}</span>
            </div>
            <h2 class="font-sans text-[20px] font-bold tracking-tight text-[var(--color-text-primary)]">{group.category}</h2>
          </div>
        </div>

        <!-- Q&A List -->
        <div class="md:w-2/3 flex flex-col gap-4">
          {#each group.items as item}
            <div class="rounded-2xl bg-[var(--color-base-surface)] border border-[var(--color-border)] shadow-sm p-6 sm:p-8 transition-all hover:border-[var(--color-border-strong)]">
              <h3 class="font-sans text-[16px] font-bold tracking-tight text-[var(--color-text-primary)]">{item.question}</h3>
              <p class="mt-3 text-[14px] leading-relaxed text-[var(--color-text-secondary)]">{item.answer}</p>
            </div>
          {/each}
        </div>
      </section>
    {/each}
  </div>

</div>
