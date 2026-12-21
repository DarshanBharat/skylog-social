export function getGameHref(game: { slug?: string | null; id?: string | null; title?: string | null }) {
  if (game.slug) {
    return `/games/${game.slug}`;
  }

  const gameId = String(game.id || '').trim();
  if (gameId.startsWith('igdb-') || gameId.startsWith('rawg-')) {
    return `/games/${gameId}`;
  }

  const title = String(game.title || '').trim();
  if (title) {
    return `/games/search?q=${encodeURIComponent(title)}`;
  }

  return '/games/search';
}

export function slugifyGameTitle(title: string | null | undefined) {
  return String(title || '')
    .trim()
    .toLowerCase()
    .replace(/['"]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function getGroupGameHref(game: { slug?: string | null; id?: string | null; title?: string | null }) {
  const gameKey = game.slug || slugifyGameTitle(game.title) || game.id;
  return gameKey ? `/groups?game=${encodeURIComponent(gameKey)}` : '/groups';
}
