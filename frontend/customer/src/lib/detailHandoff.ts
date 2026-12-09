export interface CarDetailHandoffPayload {
  slug: string;
  imageUrl: string;
  rect: {
    left: number;
    top: number;
    width: number;
    height: number;
  };
  timestamp: number;
}

const STORAGE_KEY = 'auto360_car_detail_handoff_v1';
const HANDOFF_TTL_MS = 2500;

let inMemoryHandoff: CarDetailHandoffPayload | null = null;

export function normalizeMediaPath(url: string | null | undefined): string {
  if (!url) return '';
  try {
    if (/^https?:\/\//i.test(url)) {
      return new URL(url).pathname.replace(/\/thumbs\//i, '/');
    }
  } catch {
    // Ignore malformed URL and fall back to string normalization
  }
  return url.split('?')[0].split('#')[0].replace(/\/thumbs\//i, '/').trim().toLowerCase();
}

export function matchesHandoffImage(handoffUrl: string | null | undefined, heroUrl: string | null | undefined): boolean {
  const a = normalizeMediaPath(handoffUrl);
  const b = normalizeMediaPath(heroUrl);
  return Boolean(a && b && a === b);
}

export function captureCarDetailHandoff(
  payload: Omit<CarDetailHandoffPayload, 'timestamp'> & { timestamp?: number },
): void {
  const record: CarDetailHandoffPayload = {
    slug: payload.slug,
    imageUrl: payload.imageUrl,
    rect: { ...payload.rect },
    timestamp: payload.timestamp ?? Date.now(),
  };
  inMemoryHandoff = record;
  if (typeof window !== 'undefined' && typeof window.sessionStorage !== 'undefined') {
    try {
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(record));
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  }
}

export function consumeCarDetailHandoff(
  slug: string,
  now = Date.now(),
): CarDetailHandoffPayload | null {
  let candidate = inMemoryHandoff;
  inMemoryHandoff = null;

  if (!candidate && typeof window !== 'undefined' && typeof window.sessionStorage !== 'undefined') {
    try {
      const raw = window.sessionStorage.getItem(STORAGE_KEY);
      if (raw) {
        candidate = JSON.parse(raw) as CarDetailHandoffPayload;
      }
    } catch {
      candidate = null;
    }
  }

  if (typeof window !== 'undefined' && typeof window.sessionStorage !== 'undefined') {
    try {
      window.sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage error
    }
  }

  if (!candidate || candidate.slug !== slug) return null;
  if (now - candidate.timestamp > HANDOFF_TTL_MS || candidate.timestamp - now > 500) {
    return null;
  }
  if (candidate.rect.width <= 0 || candidate.rect.height <= 0) {
    return null;
  }
  return candidate;
}

export function clearCarDetailHandoff(): void {
  inMemoryHandoff = null;
  if (typeof window !== 'undefined' && typeof window.sessionStorage !== 'undefined') {
    try {
      window.sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }
  }
}
