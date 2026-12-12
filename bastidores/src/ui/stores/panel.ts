import { create } from 'zustand';

/** Painel lateral de 480 px (GDD 9.1): um por vez, aberto de qualquer tela. */
export type PanelTarget =
  | { readonly kind: 'player'; readonly id: string }
  | { readonly kind: 'match'; readonly id: string }
  | { readonly kind: 'club'; readonly id: string }
  | { readonly kind: 'negotiation'; readonly id: string }
  | { readonly kind: 'meeting'; readonly id: string }
  | { readonly kind: 'agent'; readonly id: string };

interface PanelState {
  target: PanelTarget | null;
  open: (target: PanelTarget) => void;
  close: () => void;
}

export const usePanel = create<PanelState>()((set) => ({
  target: null,
  open: (target) => set({ target }),
  close: () => set({ target: null }),
}));
