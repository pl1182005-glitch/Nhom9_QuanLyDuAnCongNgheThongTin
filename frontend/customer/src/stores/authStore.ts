import { create } from 'zustand';
import {
  hasCsrfSessionCookie,
  loginApi,
  logoutApi,
  refreshSessionApi,
  registerApi,
  registerAuthCallbacks,
  setApiAccessToken,
  type UserProfile,
} from '../services/apiClient';

interface AuthState {
  user: UserProfile | null;
  isRestoringSession: boolean;
  isAuthModalOpen: boolean;
  authModalTab: 'login' | 'register';
  openAuthModal: (tab?: 'login' | 'register') => void;
  closeAuthModal: () => void;
  login: (email: string, password: string) => Promise<void>;
  registerAndLogin: (email: string, password: string, fullName: string, phoneNumber?: string) => Promise<void>;
  tryRestoreSession: () => Promise<void>;
  logout: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => {
  registerAuthCallbacks(
    (auth) => set({ user: auth.user }),
    () => set({ user: null }),
  );

  return {
    user: null,
    isRestoringSession: hasCsrfSessionCookie(),
    isAuthModalOpen: false,
    authModalTab: 'login',

    openAuthModal: (tab = 'login') => set({ isAuthModalOpen: true, authModalTab: tab }),
    closeAuthModal: () => set({ isAuthModalOpen: false }),

    login: async (email, password) => {
      const res = await loginApi(email, password);
      setApiAccessToken(res.accessToken);
      set({ user: res.user, isAuthModalOpen: false, isRestoringSession: false });
    },

    registerAndLogin: async (email, password, fullName, phoneNumber) => {
      await registerApi({ email, password, fullName, phoneNumber });
      const res = await loginApi(email, password);
      setApiAccessToken(res.accessToken);
      set({ user: res.user, isAuthModalOpen: false, isRestoringSession: false });
    },

    tryRestoreSession: async () => {
      if (!hasCsrfSessionCookie()) {
        set({ isRestoringSession: false });
        return;
      }
      set({ isRestoringSession: true });
      try {
        const res = await refreshSessionApi();
        setApiAccessToken(res.accessToken);
        set({ user: res.user, isRestoringSession: false });
      } catch {
        setApiAccessToken(null);
        set({ user: null, isRestoringSession: false });
      }
    },

    logout: async () => {
      try {
        await logoutApi();
      } finally {
        setApiAccessToken(null);
        set({ user: null, isRestoringSession: false });
      }
    },
  };
});
