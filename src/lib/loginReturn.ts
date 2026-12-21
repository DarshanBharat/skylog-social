const RETURN_KEY = 'skylog_login_return';

export function safeGameReturn(value: string | null): string | null {
  if (!value || !value.startsWith('/games/') || value.includes('\\')) return null;
  try {
    const url = new URL(value, 'https://skylog.local');
    if (url.origin !== 'https://skylog.local' || !url.pathname.startsWith('/games/')) return null;
    return url.pathname + url.search;
  } catch {
    return null;
  }
}

export function loginForGame(gameHref: string): string {
  const next = safeGameReturn(`${gameHref}${gameHref.includes('?') ? '&' : '?'}log=1`) || '/games/search';
  return `/login?next=${encodeURIComponent(next)}`;
}

export function rememberGameReturn(value: string | null) {
  const next = safeGameReturn(value);
  if (!next) return;
  try { sessionStorage.setItem(RETURN_KEY, next); } catch { /* URL still provides the return path. */ }
}

export function readGameReturn(): string | null {
  try { return safeGameReturn(sessionStorage.getItem(RETURN_KEY)); } catch { return null; }
}

export function clearGameReturn() {
  try { sessionStorage.removeItem(RETURN_KEY); } catch { /* Storage may be unavailable. */ }
}
