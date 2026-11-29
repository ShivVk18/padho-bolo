// Shared state between useBackGuard (called by a page) and the shell's confirm dialog.
import { create } from "zustand";

export interface BackGuardPrompt {
  confirm: () => void;
  cancel: () => void;
}

interface BackGuardState {
  /** a page is currently guarding back navigation (e.g. recording on /read) */
  active: boolean;
  /** non-null while the "पढ़ना रोकें?" dialog is open */
  prompt: BackGuardPrompt | null;
  setActive: (active: boolean) => void;
  setPrompt: (prompt: BackGuardPrompt | null) => void;
}

export const useBackGuardStore = create<BackGuardState>((set) => ({
  active: false,
  prompt: null,
  setActive: (active) => set({ active }),
  setPrompt: (prompt) => set({ prompt }),
}));
