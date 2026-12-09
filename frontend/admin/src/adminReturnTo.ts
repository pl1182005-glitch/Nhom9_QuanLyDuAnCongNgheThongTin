export function adminReturnTo(value: unknown): string {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//')) return '/';

  const origin = 'https://auto360.local';
  const url = new URL(`/admin${value}`, origin);
  if (url.origin !== origin || !url.pathname.startsWith('/admin/')) return '/';

  const path = url.pathname.slice('/admin'.length);
  // Reject escaped separators as well as paths that resolve back to the login screen.
  if (path.startsWith('//') || /%(?:2f|5c)/i.test(path) || value.split(/[?#]/, 1)[0].includes('\\')) return '/';
  try {
    if (decodeURIComponent(path).split('/')[1].toLowerCase() === 'login') return '/';
  } catch {
    return '/';
  }
  return path + url.search + url.hash;
}
