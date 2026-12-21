<div align="center">

<img src="static/brand/skylog-social-preview-v1.png" alt="Skylog — Track, review, and share the games you play on AT Protocol" width="720" />

# Skylog

**Open-source game tracker, review journal, and social gaming hub built on the [AT Protocol](https://atproto.com).**

<p align="center">
  <a href="https://skylog.social"><img src="https://img.shields.io/badge/live-skylog.social-0085ff?style=flat-square" alt="Live App" /></a>
  <a href="https://bsky.app/profile/skylog-social.bsky.social"><img src="https://img.shields.io/badge/bluesky-%40skylog--social.bsky.social-1185fe?style=flat-square&logo=bluesky&logoColor=white" alt="Bluesky" /></a>
  <a href="https://kit.svelte.dev"><img src="https://img.shields.io/badge/SvelteKit-Svelte%205-ff3e00?style=flat-square&logo=svelte&logoColor=white" alt="SvelteKit" /></a>
  <a href="https://nodejs.org"><img src="https://img.shields.io/badge/Node.js-%E2%89%A524%20%7C%2026%20LTS-339933?style=flat-square&logo=node.js&logoColor=white" alt="Node.js" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue?style=flat-square" alt="License: MIT" /></a>
</p>

<p align="center">
  <a href="https://skylog.social">Live Site</a> &middot;
  <a href="https://bsky.app/profile/skylog-social.bsky.social">Bluesky</a> &middot;
  <a href="#features">Features</a> &middot;
  <a href="#at-protocol-lexicons">Lexicons</a> &middot;
  <a href="#faq">FAQ</a> &middot;
  <a href="#local-development">Local Development</a>
</p>

</div>

---

## Why Skylog?

Most game trackers lock your backlog, ratings, and reviews inside a single closed platform. **Skylog** stores your game logs and reviews directly in your own **AT Protocol repository** (Bluesky PDS), giving you real data ownership with optional social sharing, rich game metadata, and community features on top.

## Features

- **Discover & Search** — Browse popular and recently released games powered by IGDB, with Steam metadata and HowLongToBeat estimates.
- **Rich Game Pages** — View posters, screenshots, release info, community reviews, and friend activity in one place.
- **Game Logging & Reviews** — Track play status, star ratings, playtime, platforms, replays, and written reviews.
- **AT Protocol Native** — Sign in securely with official Bluesky / ATProto OAuth (PKCE + DPoP). Your password never touches Skylog, and sharing logs to Bluesky is completely optional.
- **Profiles & Stats** — Showcase your gaming library, activity timeline, linked gaming handles, and personal stats.
- **Groups & Lobbies** — Find players and coordinate multiplayer sessions with built-in lobbies and group chat.
- **Steam Library Import** — Bring your owned Steam library into Skylog to jumpstart your backlog.
- **Privacy-Friendly Analytics** — Optional self-hosted [Umami](https://umami.is) integration with no user identity tracking.

## Architecture

```mermaid
flowchart LR
    Browser["Browser (Svelte 5 + ATProto OAuth)"]
    App["SvelteKit Server (Node 26 Cluster)"]
    PG[("PostgreSQL 19\n(Drizzle ORM)")]
    Redis[("Valkey 9 / Redis\n(Cache)")]
    PDS["User's ATProto PDS\n(Bluesky / Self-hosted)"]
    Meta["IGDB · Steam · HLTB"]

    Browser -->|HTTPS| App
    Browser <-->|OAuth + Record Writes| PDS
    App --> PG
    App --> Redis
    App -->|Verification & Sync| PDS
    App --> Meta
```

- **Auth & ownership:** Browser clients authenticate directly with their PDS via ATProto OAuth. Server mutations verify record ownership, DID documents, and service auth tokens before indexing.
- **Persistence:** PostgreSQL stores the managed record index, moderation records, lobbies, and group chat. Valkey (Redis-compatible) handles caching and fast repeat reads.
- **Background sync:** A leader-locked background cycle keeps indexed ATProto repositories and follow relationships up to date without slowing down page loads.

## AT Protocol Lexicons

Skylog defines 8 open lexicon schemas in [`lexicons/`](lexicons/):

| Lexicon ID | Description |
| --- | --- |
| `social.skylog.game.log` | Canonical structured record of a user's relationship to a game |
| `social.skylog.review` | Long-form game review authored by a Skylog user |
| `social.skylog.group.lobby` | Multiplayer lobby or group-finder post for coordinating players |
| `social.skylog.group.message` | Chat message posted into a Skylog group or lobby |
| `social.skylog.profile.preferences` | App-specific behavior and default publishing preferences |
| `social.skylog.profile.socials` | Gaming handles and public contact points for a profile |
| `social.skylog.report` | User-submitted moderation report against content or an account |
| `social.skylog.appeal` | Appeal against a moderation action or label |

## Tech Stack

- **Frontend & SSR:** SvelteKit, Svelte 5 (runes mode), TypeScript, Tailwind CSS v4
- **Runtime:** Node.js `>=24.0.0` (Node 26 LTS in Docker, clustered via `@sveltejs/adapter-node`)
- **Database & Cache:** PostgreSQL 19, Drizzle ORM, Valkey 9 / Redis (`ioredis`)
- **AT Protocol:** `@atproto/api`, `@atproto/crypto`, `@atproto/oauth-client-browser`
- **External Data:** IGDB, Steam Web API, HowLongToBeat (`howlongtobeat-core`)
- **Containers:** Docker, Docker Compose, Caddy

## FAQ

<details>
<summary><strong>What is Skylog, and how is it different from traditional game trackers?</strong></summary>
<br />
Skylog is an open-source, decentralized platform for logging your gaming history, rating games, writing reviews, and managing your backlog. Unlike traditional game trackers where your data is locked inside a private company's database, Skylog writes structured records directly to your own AT Protocol repository (Personal Data Server). That means you own your gaming history, and it integrates naturally with your Bluesky identity and social graph.
</details>

<details>
<summary><strong>Do I need a Bluesky account to use Skylog, and how does sign-in stay secure?</strong></summary>
<br />
You can browse game pages, community reviews, and public profiles without an account. To log games, write reviews, import Steam games, or join lobbies, you sign in with your Bluesky / AT Protocol handle (such as <code>alice.bsky.social</code> or a custom domain).
<br /><br />
Skylog uses official <strong>AT Protocol OAuth</strong> with PKCE and DPoP — you authenticate directly with your provider (such as Bluesky or a self-hosted PDS) and <strong>never</strong> enter your password on Skylog.
</details>

<details>
<summary><strong>Where is my data stored, and what happens if Skylog ever shuts down?</strong></summary>
<br />
Your canonical game logs, reviews, preferences, and linked gaming socials live inside your own AT Protocol repository tied to your decentralized identity (DID). Skylog's PostgreSQL database only acts as an app-view index and hosts community features like lobbies, group chat, and moderation.
<br /><br />
If Skylog ever went offline, your records would remain intact on your PDS, and any other app supporting the open <code>social.skylog.*</code> lexicons could read and display your entire gaming history.
</details>

<details>
<summary><strong>Are my game logs and reviews public?</strong></summary>
<br />
Yes. Because AT Protocol repositories are public by design, any game log, rating, or review you publish is publicly readable on the network. Avoid logging anything you would not want visible on a public profile or social feed.
</details>

<details>
<summary><strong>Does Skylog automatically post to my Bluesky feed?</strong></summary>
<br />
No. Skylog never posts to your Bluesky timeline without your explicit action. When logging or reviewing a game, sharing to Bluesky is an opt-in toggle — if you enable it, Skylog creates a formatted Bluesky post (with optional stats reply and review link) on your behalf.
</details>

<details>
<summary><strong>Can I edit or delete my logs and shared Bluesky posts?</strong></summary>
<br />
Yes. You can update your status, rating, playtime, or review text at any time, or delete a log completely. When you delete a log that was shared to Bluesky, Skylog also tracks and cleans up the associated shared post and stats reply references in your repository so nothing is left orphaned.
</details>

<details>
<summary><strong>Where do game details, playtime estimates, and Steam imports come from?</strong></summary>
<br />
<ul>
  <li><strong>Catalog &amp; metadata:</strong> Powered by <strong>IGDB</strong> (backed by Twitch) for cover art, screenshots, release dates, platforms, genres, and companies.</li>
  <li><strong>Playtime estimates:</strong> Powered by <strong>HowLongToBeat</strong> to show main story, extra, and completionist times.</li>
  <li><strong>Steam integration:</strong> Uses Steam metadata and lets you match and import games from your public Steam library into Skylog.</li>
</ul>
</details>

<details>
<summary><strong>Why log on Skylog instead of just posting about games on Bluesky?</strong></summary>
<br />
Plain Bluesky posts are great for quick thoughts, but they are unstructured text. Skylog stores structured fields (game ID, play status, star rating, hours played, platform, replay flag, and review) under the <code>social.skylog.game.log</code> lexicon. That structure enables rich profile libraries, personal stats, friend activity on game pages, and filterable timelines that plain social posts cannot provide.
</details>

<details>
<summary><strong>Does Skylog track me, show ads, or sell my data?</strong></summary>
<br />
No. Skylog is completely free with no ads, no paywalls, and no third-party ad trackers. The live site uses a self-hosted, privacy-friendly Umami instance for basic aggregate page views only — it respects Do Not Track, strips query parameters, sets no advertising cookies, and never attaches your signed-in identity.
</details>

<details>
<summary><strong>Can other developers build on Skylog's AT Protocol lexicons?</strong></summary>
<br />
Yes! All 8 <code>social.skylog.*</code> schemas are published openly in the <a href="lexicons/"><code>lexicons/</code></a> directory under the MIT license. Any AT Protocol client, feed generator, or community tool can read, index, or build new experiences on top of Skylog records.
</details>

## Local Development

### Prerequisites

- **Node.js** `24+` (Node 26 LTS recommended)
- **PostgreSQL** `15+` (PostgreSQL 19 in Docker; optional for local dev — falls back to local file-backed stores when `DATABASE_URL` is unset)
- **Valkey 9 / Redis** (optional for local dev)

### Quickstart

```sh
# 1. Install dependencies
npm ci --legacy-peer-deps

# 2. Copy the example environment file and add your local keys
cp .env.example .env

# 3. Start the development server
npm run dev
```

## Project Structure

```text
.
├── db/                 SQL migrations and PostgreSQL tuning config
├── infra/umami/        Optional self-hosted Umami analytics stack
├── lexicons/           AT Protocol lexicon schemas (social.skylog.*)
├── src/
│   ├── lib/
│   │   ├── atproto/    OAuth, service auth, record lifecycle, Bluesky sharing
│   │   ├── components/ Reusable Svelte 5 UI components
│   │   ├── igdb/       IGDB API client and types
│   │   └── server/     Drizzle/Postgres persistence, Valkey/Redis cache, metrics, validation
│   └── routes/
│       ├── api/        REST endpoints and proxies
│       ├── games/      Search, game details, Steam import
│       ├── groups/     Group chat and lobby discovery
│       ├── privacy/    Privacy policy
│       └── profile/    User profiles and entry detail pages
├── static/             Icons, favicons, brand assets, web manifest
└── tests/server/       Server unit and security regression tests
```

## Contributing

Contributions, bug reports, and lexicon feedback are welcome!

1. Fork the repository and create a branch from `main`.
2. Make your changes and verify everything compiles and passes tests.
3. Open a pull request describing what changed and why.

## License

Released under the [MIT License](LICENSE).
