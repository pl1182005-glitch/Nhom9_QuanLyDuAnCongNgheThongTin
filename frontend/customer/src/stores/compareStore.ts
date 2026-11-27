import { create } from 'zustand';

interface CompareState {
  compareSlugs: string[];
  favoriteSlugs: string[];
  toggleCompare: (slug: string) => { added: boolean; limitReached: boolean };
  removeCompare: (slug: string) => void;
  clearCompare: () => void;
  toggleFavorite: (slug: string) => void;
}

export const useCompareStore = create<CompareState>((set, get) => ({
  compareSlugs: ['porsche-911-carrera', 'bmw-m4-competition'],
  favoriteSlugs: [],

  toggleCompare: (slug) => {
    const current = get().compareSlugs;
    if (current.includes(slug)) {
      set({ compareSlugs: current.filter((s) => s !== slug) });
      return { added: false, limitReached: false };
    }
    if (current.length >= 4) {
      return { added: false, limitReached: true };
    }
    set({ compareSlugs: [...current, slug] });
    return { added: true, limitReached: false };
  },

  removeCompare: (slug) =>
    set((state) => ({ compareSlugs: state.compareSlugs.filter((s) => s !== slug) })),

  clearCompare: () => set({ compareSlugs: [] }),

  toggleFavorite: (slug) =>
    set((state) => ({
      favoriteSlugs: state.favoriteSlugs.includes(slug)
        ? state.favoriteSlugs.filter((s) => s !== slug)
        : [...state.favoriteSlugs, slug],
    })),
}));
