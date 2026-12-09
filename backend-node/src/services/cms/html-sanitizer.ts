const DANGEROUS_BLOCK_TAGS = /<(script|style|iframe|object|embed|svg|math|form|textarea|template|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi;
const DANGEROUS_SELF_CLOSING = /<(script|style|iframe|object|embed|svg|math|form|input|button|link|meta|base)\b[^>]*\/?>/gi;
const HTML_COMMENTS = /<!--[\s\S]*?-->/g;

const ALLOWED_TAGS = new Set([
  'p',
  'br',
  'strong',
  'b',
  'em',
  'i',
  'u',
  's',
  'ul',
  'ol',
  'li',
  'h2',
  'h3',
  'h4',
  'blockquote',
  'a',
  'span',
  'hr',
]);

export function sanitizeSafeUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  // Strip control chars and whitespace inside scheme checks
  const normalized = trimmed.replace(/[\u0000-\u001f\u007f\s]+/g, '').toLowerCase();
  if (
    normalized.startsWith('javascript:') ||
    normalized.startsWith('vbscript:') ||
    normalized.startsWith('data:')
  ) {
    return null;
  }
  if (
    trimmed.startsWith('/') ||
    /^https?:\/\//i.test(trimmed) ||
    /^mailto:/i.test(trimmed)
  ) {
    return trimmed;
  }
  return null;
}

function escapeAttr(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Strict server-side HTML allowlist sanitizer for CMS Articles, Promotions, and Pages.
 * Removes executable tags, inline event handlers (on*=), and unsafe URI schemes (javascript:, data:, vbscript:).
 */
export function sanitizeCmsHtml(raw: string): string {
  if (!raw) return '';
  let cleaned = raw
    .replace(HTML_COMMENTS, '')
    .replace(DANGEROUS_BLOCK_TAGS, '')
    .replace(DANGEROUS_SELF_CLOSING, '');

  // Repeat block strip once in case of nested tags like <scr<script>ipt>
  cleaned = cleaned.replace(DANGEROUS_BLOCK_TAGS, '').replace(DANGEROUS_SELF_CLOSING, '');

  return cleaned.replace(/<\/?([a-zA-Z][a-zA-Z0-9:-]*)([^>]*)>/g, (full, tagName: string, attrs: string) => {
    const tag = tagName.toLowerCase();
    if (!ALLOWED_TAGS.has(tag)) {
      return '';
    }
    const isClosing = full.startsWith('</');
    if (isClosing) {
      if (tag === 'br' || tag === 'hr') return '';
      return `</${tag}>`;
    }
    if (tag === 'br' || tag === 'hr') {
      return `<${tag} />`;
    }
    if (tag === 'a') {
      const hrefMatch = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i.exec(attrs || '');
      const rawHref = hrefMatch ? hrefMatch[1] ?? hrefMatch[2] ?? hrefMatch[3] : '';
      const safeHref = sanitizeSafeUrl(rawHref);
      if (!safeHref) return '<a>';
      const external = /^https?:\/\//i.test(safeHref);
      return external
        ? `<a href="${escapeAttr(safeHref)}" target="_blank" rel="noopener noreferrer">`
        : `<a href="${escapeAttr(safeHref)}">`;
    }
    return `<${tag}>`;
  });
}
