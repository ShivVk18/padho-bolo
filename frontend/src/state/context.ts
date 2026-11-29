import { createContext, useContext } from "react";
import type { User, AssessResult, Child, ChildCreate, Passage, ReadingLanguage } from "@contracts/types";
import type { HealthState } from "@/lib/api";
import type { AppMode, Connection } from "@/lib/mode";
import type { Prefs } from "@/lib/prefs";
import type { AssessInput, Backend } from "@/lib/service";

export interface AppState {
  prefs: Prefs;
  updatePrefs: (p: Partial<Prefs>) => void;
  mode: AppMode;
  health: HealthState;
  /** Top-bar pill: "online" (Whisper ready), "starting" (server up, Whisper loading), "offline", "demo". */
  connection: Connection;
  demo: boolean;
  enterDemo: () => void;
  exitDemo: () => void;
  chooseBrowserFallback: () => void;
  backend: Backend;
  /** null while loading */
  children: Child[] | null;
  child: Child | null;
  addChild: (c: ChildCreate) => Promise<Child>;
  /** Make `id` the selected child (persisted in prefs, survives refresh). */
  selectChild: (id: number) => void;
  /** Delete a child (server or local engine) and pick another one if it was selected. */
  removeChild: (id: number) => Promise<void>;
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
  /** v4: the logged-in parent (null when logged out, offline-only or in demo) */
  user: User | null;
  /** v4: end the session and forget this parent's data on this device */
  logout: () => Promise<void>;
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
