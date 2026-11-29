// Parent session (v4 accounts). The bearer token + user live in localStorage so a refresh keeps you logged in.
// Every API call sends the token (lib/api.ts); a 401 `auth_required` logs out and the guard sends you to /login.
import { create } from "zustand";
import type { User } from "@contracts/types";
import { safeGet, safeSet } from "./prefs";

export const AUTH_KEY = "padho-bolo:auth";

export interface AuthState {
  token: string | null;
  user: User | null;
  setAuth: (token: string, user: User) => void;
  clear: () => void;
}

function load(): { token: string | null; user: User | null } {
  try {
    const raw = safeGet(AUTH_KEY);
    if (!raw) return { token: null, user: null };
    const v = JSON.parse(raw) as { token?: unknown; user?: unknown };
    if (typeof v.token === "string" && v.user && typeof v.user === "object") return { token: v.token, user: v.user as User };
  } catch {
    /* ignore a broken entry */
  }
  return { token: null, user: null };
}

export const useAuth = create<AuthState>((set) => ({
  ...load(),
  setAuth: (token, user) => {
    safeSet(AUTH_KEY, JSON.stringify({ token, user }));
    set({ token, user });
  },
  clear: () => {
    safeSet(AUTH_KEY, null);
    set({ token: null, user: null });
  },
}));

/** Current token (non-React callers: the API client, the WebSocket). */
export function authToken(): string | null {
  return useAuth.getState().token;
}

/** Re-read storage (tests, other tabs). */
export function reloadAuth(): void {
  const v = load();
  useAuth.setState(v);
}
