import { create } from 'zustand';
import type { ShellSummary } from '../../engine';

/** Espelho, na interface, do que o motor informa sobre a carreira aberta. */
interface SessionState {
  saveId: string | null;
  saveName: string | null;
  summary: ShellSummary | null;
  /** Um comando está rodando no worker (bloqueia Continuar duplo). */
  busy: boolean;
  /** Sobe a cada comando aplicado: as telas recarregam suas consultas. */
  revision: number;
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
  revision: 0,
  open: (saveId, saveName, summary) => set((s) => ({ saveId, saveName, summary, busy: false, revision: s.revision + 1 })),
  setSummary: (summary) => set((s) => ({ summary, revision: s.revision + 1 })),
  setBusy: (busy) => set({ busy }),
  close: () => set({ saveId: null, saveName: null, summary: null, busy: false }),
}));
