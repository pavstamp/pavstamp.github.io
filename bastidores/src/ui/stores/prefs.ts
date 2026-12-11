import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface PrefsState {
  /** Preferência do jogador; abaixo de 1280 px a barra recolhe sozinha. */
  sidebarCollapsed: boolean;
  toggleSidebar: () => void;
}

export const usePrefs = create<PrefsState>()(
  persist(
    (set) => ({
      sidebarCollapsed: false,
      toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
    }),
    { name: 'bastidores.prefs' },
  ),
);
