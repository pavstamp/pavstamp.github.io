import { create } from 'zustand';
import type { ShellSummary } from '../../engine';

/** Espelho, na interface, do que o motor informa sobre a carreira aberta. */
interface SessionState {
  saveId: string | null;
  saveName: string | null;
  summary: ShellSummary | null;
  /** Um comando está rodando no worker (bloqueia Continuar duplo). */
  busy: boolean;
  open: (saveId: string, saveName: string, summary: ShellSummary) => void;
  setSummary: (summary: ShellSummary) => void;
  setBusy: (busy: boolean) => void;
  close: () => void;
}

export const useSession = create<SessionState>()((set) => ({
  saveId: null,
  saveName: null,
  summary: null,
  busy: false,
  open: (saveId, saveName, summary) => set({ saveId, saveName, summary, busy: false }),
  setSummary: (summary) => set({ summary }),
  setBusy: (busy) => set({ busy }),
  close: () => set({ saveId: null, saveName: null, summary: null, busy: false }),
}));
