const BLUESKY_LIMIT = 300;
const HASHTAG = '#skylog';

type Status = 'playing' | 'completed' | 'dropped' | 'backlog' | 'wishlist';

export interface BuildPostInput {
  status: Status;
  gameTitle: string;
  rating?: number | null;
  review?: string | null;
  hoursPlayed?: number | null;
  platform?: string | null;
  recommended?: boolean | null;
  difficulty?: string | null;
  replayCount?: number | null;
  wouldReplay?: boolean | null;
  mood?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  gameUrl?: string;
}

function normalizeText(value: string | null | undefined) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

function truncate(value: string, maxLength: number) {
  if (maxLength <= 0) return '';
  if (value.length <= maxLength) return value;
  if (maxLength <= 3) return '.'.repeat(maxLength);
  // Keep surrogate pairs and combined emoji intact when shortening a post.
  const segments = new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(value);
  let shortened = '';
  for (const { segment } of segments) {
    if (shortened.length + segment.length > maxLength - 3) break;
    shortened += segment;
  }
  return `${shortened.trimEnd()}...`;
}

function fitWithHashtag(lines: string[]) {
  const cleanLines = lines.filter(Boolean);
  const withoutTag = cleanLines.join('\n');
  const separator = withoutTag ? '\n\n' : '';
  const baseLength = separator.length + HASHTAG.length;

  if (withoutTag.length + baseLength <= BLUESKY_LIMIT) {
    return `${withoutTag}${separator}${HASHTAG}`;
  }

  const available = BLUESKY_LIMIT - baseLength;
  return `${truncate(withoutTag, available)}${separator}${HASHTAG}`;
}

export function buildBlueskyPostText(input: BuildPostInput) {
  const review = normalizeText(input.review);
  if (!review) return '';
  return truncate(review, BLUESKY_LIMIT);
}

export function buildBlueskyEmbedDescription(input: BuildPostInput) {
  const statusLabel: Record<Status, string> = {
    playing: 'Playing',
    completed: 'Completed',
    dropped: 'Dropped',
    backlog: 'Backlog',
    wishlist: 'Wishlist'
  };
  const details = [
    statusLabel[input.status],
    input.rating ? `${(input.rating / 2) % 1 === 0 ? String(input.rating / 2) : (input.rating / 2).toFixed(1)}/5` : '',
    input.hoursPlayed ? `${input.hoursPlayed}h` : '',
    normalizeText(input.platform),
    normalizeText(input.review)
  ].filter(Boolean).join(' | ');

  return truncate(details, BLUESKY_LIMIT);
}

export function buildBlueskyStatsReply(input: BuildPostInput & { gameUrl: string }) {
  const labels: Record<Status, string> = {
    playing: 'Playing', completed: 'Completed', dropped: 'Dropped',
    backlog: 'Backlog', wishlist: 'Wishlist'
  };
  const lines = [truncate(normalizeText(input.gameTitle), 60), '', `Status: ${labels[input.status]}`];
  if (input.rating) lines.push(`Rating: ${input.rating / 2}/5`);
  if (input.hoursPlayed != null) lines.push(`Time Played: ${input.hoursPlayed} hrs`);
  if (input.platform) lines.push(`Platform: ${truncate(normalizeText(input.platform), 35)}`);
  if (input.recommended != null) lines.push(`Recommended: ${input.recommended ? 'Yes' : 'No'}`);
  if (input.difficulty) lines.push(`Difficulty: ${truncate(normalizeText(input.difficulty), 25)}`);
  if (input.startDate) lines.push(`Start Date: ${truncate(normalizeText(input.startDate), 10)}`);
  if (input.endDate) lines.push(`End Date: ${truncate(normalizeText(input.endDate), 10)}`);
  if (input.wouldReplay != null) lines.push(`Would Replay: ${input.wouldReplay ? 'Yes' : 'No'}`);
  if (input.mood) lines.push(`Mood: ${truncate(normalizeText(input.mood), 25)}`);

  // Reserve space for the clickable link, even when all optional stats are filled in.
  const linkLabel = 'Full review on Skylog';
  const footer = `\n\n${linkLabel}\n#skylog`;
  const text = `${truncate(lines.join('\n'), BLUESKY_LIMIT - footer.length)}${footer}`;
  const encoder = new TextEncoder();
  const linkStart = text.lastIndexOf(linkLabel);
  const tagStart = text.lastIndexOf('#skylog');
  return {
    text,
    facets: [
      {
        index: { byteStart: encoder.encode(text.slice(0, linkStart)).length, byteEnd: encoder.encode(text.slice(0, linkStart + linkLabel.length)).length },
        features: [{ $type: 'app.bsky.richtext.facet#link' as const, uri: input.gameUrl }]
      },
      {
        index: { byteStart: encoder.encode(text.slice(0, tagStart)).length, byteEnd: encoder.encode(text).length },
        features: [{ $type: 'app.bsky.richtext.facet#tag' as const, tag: 'skylog' }]
      }
    ],
    embed: {
      $type: 'app.bsky.embed.external' as const,
      external: {
        uri: input.gameUrl,
        title: truncate(`${normalizeText(input.gameTitle)} - ${labels[input.status]}`, 300),
        description: buildBlueskyEmbedDescription(input)
      }
    }
  };
}
