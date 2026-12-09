import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export const COMPARE_MAX_ITEMS = 4;
export const COMPARE_MIN_ITEMS = 2;
export const COMPARE_SUGGESTED_SLUGS = [
  'porsche-911-carrera',
  'bmw-m4-competition',
  'lamborghini-revuelto',
] as const;

const RETIRED_SLUG_REDIRECTS: Record<string, string> = {
  'audi-a8l': 'audi-rs7',
  'audi-rs-q8': 'audi-r8',
  'bmw-i7': 'bmw-m2',
  'bmw-xm': 'bmw-m5-g90',
  'mercedes-g580-eq': 'mercedes-amg-g63',
  'mercedes-amg-gt-coupe': 'mercedes-amg-sl63',
};

function normalizeSlug(slug: string): string {
  return RETIRED_SLUG_REDIRECTS[slug] ?? slug;
}

function normalizeSlugList(slugs: readonly string[], maxItems?: number): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of slugs) {
    const next = normalizeSlug(raw);
    if (!next || seen.has(next)) continue;
    seen.add(next);
    out.push(next);
    if (maxItems !== undefined && out.length >= maxItems) break;
  }
  return out;
}

interface CompareState {
  compareSlugs: string[];
  favoriteSlugs: string[];
  toggleCompare: (slug: string) => { added: boolean; limitReached: boolean };
  removeCompare: (slug: string) => void;
  clearCompare: () => void;
  toggleFavorite: (slug: string) => void;
}

export const useCompareStore = create<CompareState>()(
  persist(
    (set, get) => ({
      compareSlugs: [],
      favoriteSlugs: [],

      toggleCompare: (rawSlug) => {
        const slug = normalizeSlug(rawSlug);
        const current = get().compareSlugs;
        if (current.includes(slug)) {
          set({ compareSlugs: current.filter((s) => s !== slug) });
          return { added: false, limitReached: false };
        }
        if (current.length >= COMPARE_MAX_ITEMS) {
          return { added: false, limitReached: true };
        }
        set({ compareSlugs: [...current, slug] });
        return { added: true, limitReached: false };
      },

      removeCompare: (rawSlug) => {
        const slug = normalizeSlug(rawSlug);
        set((state) => ({ compareSlugs: state.compareSlugs.filter((s) => s !== slug) }));
      },

      clearCompare: () => set({ compareSlugs: [] }),

      toggleFavorite: (rawSlug) => {
        const slug = normalizeSlug(rawSlug);
        set((state) => ({
          favoriteSlugs: state.favoriteSlugs.includes(slug)
            ? state.favoriteSlugs.filter((s) => s !== slug)
            : [...state.favoriteSlugs, slug],
        }));
      },
    }),
    {
      name: 'auto360-compare-v2',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        compareSlugs: state.compareSlugs,
        favoriteSlugs: state.favoriteSlugs,
      }),
      onRehydrateStorage: () => (state) => {
        if (!state) return;
        state.compareSlugs = normalizeSlugList(state.compareSlugs, COMPARE_MAX_ITEMS);
        state.favoriteSlugs = normalizeSlugList(state.favoriteSlugs);
      },
    },
  ),
);
