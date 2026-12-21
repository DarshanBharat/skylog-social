const PALETTE = ['#1f7a8c', '#2e8b57', '#6d597a', '#b56576', '#355070', '#7f5539'];

function pickColor(seed: string) {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return PALETTE[hash % PALETTE.length];
}

function getInitials(name?: string, handle?: string) {
  const source = (name || handle || 'skylog').replace(/^@/, '').trim();
  const words = source.split(/[\s._-]+/).filter(Boolean);
  const initials = words.slice(0, 2).map((word) => word[0]?.toUpperCase() ?? '').join('');
  return initials || 'ST';
}

export function buildAvatarFallback(name?: string, handle?: string) {
  const initials = getInitials(name, handle);
  const color = pickColor(`${name || ''}:${handle || ''}`);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" aria-label="${initials}"><rect width="64" height="64" rx="32" fill="${color}"/><text x="50%" y="54%" text-anchor="middle" dominant-baseline="middle" fill="#f5f7f8" font-family="Arial, sans-serif" font-size="24" font-weight="700">${initials}</text></svg>`;

  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

export function resolveAvatar(src: string | undefined | null, name?: string, handle?: string) {
  if (src && src.trim()) return src;
  return buildAvatarFallback(name, handle);
}
