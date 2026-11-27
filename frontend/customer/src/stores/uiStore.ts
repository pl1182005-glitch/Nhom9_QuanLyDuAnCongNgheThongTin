import { create } from 'zustand';

export type RenderQualityTier = 'Low' | 'Medium' | 'High';

interface UiState {
  quality: RenderQualityTier;
  isDrawerOpen: boolean;
  setQuality: (q: RenderQualityTier) => void;
  setDrawerOpen: (open: boolean) => void;
}

export const useUiStore = create<UiState>((set) => ({
  quality: 'High',
  isDrawerOpen: false,
  setQuality: (quality) => set({ quality }),
  setDrawerOpen: (isDrawerOpen) => set({ isDrawerOpen }),
}));
