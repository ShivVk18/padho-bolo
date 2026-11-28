import { createContext, useContext } from "react";
import type { AssessResult, Child, ChildCreate, Passage, ReadingLanguage } from "@contracts/types";
import type { HealthState } from "@/lib/api";
import type { AppMode } from "@/lib/mode";
import type { Prefs } from "@/lib/prefs";
import type { AssessInput, Backend } from "@/lib/service";

export interface AppState {
  prefs: Prefs;
  updatePrefs: (p: Partial<Prefs>) => void;
  mode: AppMode;
  health: HealthState;
  demo: boolean;
  enterDemo: () => void;
  exitDemo: () => void;
  chooseBrowserFallback: () => void;
  backend: Backend;
  /** null while loading */
  children: Child[] | null;
  child: Child | null;
  addChild: (c: ChildCreate) => Promise<Child>;
  /** Switch the language the selected child reads (PATCH on server, Dexie locally). */
  setReadingLanguage: (language: ReadingLanguage) => Promise<void>;
  passage: Passage | null;
  loadPassage: () => Promise<Passage | null>;
  /** starts assessment; Checking screen awaits `assessing` */
  startAssess: (input: Omit<AssessInput, "child" | "passage">) => void;
  assessing: Promise<AssessResult> | null;
  result: AssessResult | null;
  setResult: (r: AssessResult | null) => void;
  deleteAll: () => Promise<void>;
  hindiVoice: boolean | null;
  /** speak in the current UI language at the current rate (cancels previous speech) */
  say: (text: string) => Promise<void>;
}

export const AppContext = createContext<AppState | null>(null);

export function useApp(): AppState {
  const v = useContext(AppContext);
  if (!v) throw new Error("useApp outside AppProvider");
  return v;
}
