import { useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useAuth } from "@/lib/auth";
import { api } from "@/lib/api";
import { QueryClientContext } from "@tanstack/react-query";
import type { AssessResult, Child, ChildCreate, Passage, ReadingLanguage } from "@contracts/types";
import { API_BASE, pollHealth, type HealthState } from "@/lib/api";
import { clearLocalData } from "@/lib/db";
import { connectionOf, decideMode, isDemoUrl, serverReachable } from "@/lib/mode";
import { clearChildrenCache, clearPrefs, loadChildrenCache, loadPrefs, savePrefs, DEFAULT_PREFS, type Prefs } from "@/lib/prefs";
import { qk } from "@/lib/queryKeys";
import { demoBackend, localBackend, serverBackend, type Backend } from "@/lib/service";
import { SERVER_VOICE, speaker } from "@/lib/tts";
import { useBackGuardStore } from "@/components/app/shell/backGuardStore";
import { I18nContext, translate, type Lang } from "@/i18n";
import { AppContext, type AppState } from "./context";
import { runSyncPending, type SyncFn } from "./sync";

const BACKENDS: Record<Backend["kind"], Backend> = { server: serverBackend, local: localBackend, demo: demoBackend };

function initialDemo(): boolean {
  try {
    return isDemoUrl(window.location.search);
  } catch {
    return false;
  }
}

/** Which `prefs.childId` slot holds the selected child for the current engine. */
function selectionScope(kind: Backend["kind"]): "server" | "local" | "demo" {
  if (kind === "demo") return "demo";
  if (kind === "server") return "server";
  // Offline with known server children: same ids as the server world.
  return loadChildrenCache().length > 0 ? "server" : "local";
}

export function AppProvider({
  children: content,
  pollHealthFn = pollHealth,
  syncFn = runSyncPending,
}: {
  children: ReactNode;
  pollHealthFn?: typeof pollHealth;
  /** offline → online sync (A2's `syncPending`); injectable for tests */
  syncFn?: SyncFn;
}) {
  const queryClient = useContext(QueryClientContext);
  const [prefs, setPrefs] = useState<Prefs>(loadPrefs);
  const [demo, setDemo] = useState<boolean>(initialDemo);
  const [health, setHealth] = useState<HealthState>({ kind: "unknown" });
  // While a page guards back navigation (recording), the engine must not switch under it.
  const guarded = useBackGuardStore((s) => s.active);
  const [modeHealth, setModeHealth] = useState<HealthState>(health);
  if (!guarded && modeHealth !== health) setModeHealth(health); // adjust during render (no effect)
  const [preferBrowser, setPreferBrowser] = useState(false);
  const [loaded, setLoaded] = useState<{ kind: Backend["kind"]; list: Child[] } | null>(null);
  const [passage, setPassage] = useState<Passage | null>(null);
  const [assessing, setAssessing] = useState<Promise<AssessResult> | null>(null);
  const [result, setResult] = useState<AssessResult | null>(null);
  const [hindiVoice, setHindiVoice] = useState<boolean | null>(null);

  const mode = decideMode({ demo, health: modeHealth, preferBrowser });
  const connection = connectionOf(demo, health);
  const backend: Backend = BACKENDS[mode === "demo" ? "demo" : mode === "server" ? "server" : "local"];

  const updatePrefs = useCallback((p: Partial<Prefs>) => {
    setPrefs((old) => {
      const next = { ...old, ...p, childId: { ...old.childId, ...(p.childId ?? {}) } };
      savePrefs(next);
      return next;
    });
  }, []);

  // Health polling (not needed in demo mode).
  useEffect(() => {
    if (demo) return;
    return pollHealthFn((s) => {
      setHealth(s);
      if (s.kind === "ok") queryClient?.setQueryData(qk.health, s.health);
    });
  }, [demo, pollHealthFn, queryClient]);

  // Speech settings follow prefs.
  // v4: use the server's voice (Piper female Hindi / Sarvam) when the server offers one.
  const serverTts =
    !demo && health.kind === "ok" && (health.health as { tts?: string }).tts !== undefined && (health.health as { tts?: string }).tts !== "none";
  useEffect(() => {
    // The TTS service (backend/, via /api/tts); the browser's own voice only if that fails.
    speaker.server = serverTts ? { url: (text, l, speed) => `${API_BASE}/tts?lang=${l}&speed=${speed.toFixed(2)}&text=${encodeURIComponent(text)}` } : SERVER_VOICE;
  }, [serverTts]);

  useEffect(() => {
    speaker.rate = prefs.rate;
    speaker.lang = prefs.lang;
    document.documentElement.lang = prefs.lang;
  }, [prefs.rate, prefs.lang]);

  useEffect(() => {
    let alive = true;
    const check = () => void speaker.hasHindiVoice().then((v) => alive && setHindiVoice(v));
    check();
    // Voices may arrive after the initial timeout.
    const synth = typeof window !== "undefined" ? window.speechSynthesis : undefined;
    synth?.addEventListener?.("voiceschanged", check);
    return () => {
      alive = false;
      synth?.removeEventListener?.("voiceschanged", check);
    };
  }, []);

  // (Re)load children whenever the storage engine changes. The previous list stays visible while
  // the new one loads (same ids thanks to the children cache), so screens never unmount on a switch.
  const backendKind = mode === "waiting" || mode === "checking" ? null : backend.kind;
  const [reloadTick, setReloadTick] = useState(0);
  // v4 accounts: a different parent (or logging out) means a different children list and different data.
  const authToken = useAuth((s) => s.token);
  const authUser = useAuth((s) => s.user);
  const lastToken = useRef(authToken);
  useEffect(() => {
    if (lastToken.current === authToken) return;
    lastToken.current = authToken;
    queryClient?.clear();
  }, [authToken, queryClient]);
  useEffect(() => {
    if (!backendKind) return;
    let alive = true;
    BACKENDS[backendKind]
      .listChildren()
      .then((list) => alive && setLoaded({ kind: backendKind, list }))
      .catch(() => alive && setLoaded((old) => ({ kind: backendKind, list: old?.list ?? [] })));
    return () => {
      alive = false;
    };
  }, [backendKind, reloadTick, authToken]);
  const kids = loaded ? loaded.list : null;
  const setKids = useCallback(
    (fn: (old: Child[]) => Child[]) => {
      if (backendKind) setLoaded((old) => ({ kind: backendKind, list: fn(old ? old.list : []) }));
    },
    [backendKind],
  );

  // Engine switch → refetch everything (demo ↔ real: drop cached data, ids overlap).
  const prevKind = useRef<Backend["kind"] | null>(null);
  useEffect(() => {
    if (!backendKind) return;
    const prev = prevKind.current;
    prevKind.current = backendKind;
    if (!prev || prev === backendKind || !queryClient) return;
    if (prev === "demo" || backendKind === "demo") void queryClient.resetQueries();
    else void queryClient.invalidateQueries();
  }, [backendKind, queryClient]);

  // Offline → online (and on start when online): sync attempts made offline, then refetch.
  const reachable = !demo && serverReachable(health);
  const wasReachable = useRef(false);
  useEffect(() => {
    const before = wasReachable.current;
    wasReachable.current = reachable;
    if (!reachable || before) return;
    let alive = true;
    syncFn()
      .catch(() => ({ synced: 0 }))
      .then(() => {
        if (!alive) return;
        void queryClient?.invalidateQueries();
        setReloadTick((n) => n + 1);
      });
    return () => {
      alive = false;
    };
  }, [reachable, syncFn, queryClient]);

  const scope = selectionScope(backendKind ?? "local");
  const child = useMemo<Child | null>(() => {
    if (!kids || kids.length === 0) return null;
    if (scope === "demo") return kids[0];
    const id = prefs.childId[scope];
    return kids.find((k) => k.id === id) ?? kids[kids.length - 1];
  }, [kids, scope, prefs.childId]);

  const selectChild = useCallback(
    (id: number) => {
      if (scope === "demo") return;
      updatePrefs({ childId: { [scope]: id } });
    },
    [scope, updatePrefs],
  );

  const addChild = useCallback(
    async (c: ChildCreate) => {
      const created = await backend.createChild(c);
      setKids((old) => [...old.filter((k) => k.id !== created.id), created]);
      const s = selectionScope(backend.kind);
      if (s !== "demo") updatePrefs({ childId: { [s]: created.id } });
      void queryClient?.invalidateQueries({ queryKey: qk.children });
      return created;
    },
    [backend, updatePrefs, setKids, queryClient],
  );

  const removeChild = useCallback(
    async (id: number) => {
      await backend.deleteChild(id);
      setKids((old) => old.filter((k) => k.id !== id));
      if (child?.id === id) setResult(null);
      queryClient?.removeQueries({ predicate: (q) => q.queryKey[1] === id });
      void queryClient?.invalidateQueries({ queryKey: qk.overview });
    },
    [backend, setKids, child, queryClient],
  );

  const setReadingLanguage = useCallback(
    async (language: ReadingLanguage) => {
      if (!child || child.reading_language === language) return;
      const updated = await backend.updateChild(child.id, { reading_language: language });
      setKids((old) => old.map((k) => (k.id === updated.id ? updated : k)));
      // The next story must come in the new language.
      setPassage(null);
      setResult(null);
    },
    [child, backend, setKids],
  );

  const loadPassage = useCallback(async () => {
    if (!child) return null;
    const p = await backend.nextPassage(child);
    setPassage(p);
    return p;
  }, [child, backend]);

  const startAssess = useCallback<AppState["startAssess"]>(
    (input) => {
      if (!child || !passage) return;
      setResult(null);
      const p = backend.assess({ ...input, child, passage });
      p.catch(() => {}); // handled by the Checking screen
      setAssessing(p);
    },
    [backend, child, passage],
  );

  const deleteAll = useCallback(async () => {
    speaker.cancel();
    if (mode === "server" && kids) {
      await Promise.allSettled(kids.map((k) => serverBackend.deleteChild(k.id)));
    }
    await clearLocalData().catch(() => {});
    clearChildrenCache();
    clearPrefs();
    setPrefs({ ...DEFAULT_PREFS, lang: prefs.lang, rate: prefs.rate, childId: {} });
    savePrefs({ ...DEFAULT_PREFS, lang: prefs.lang, rate: prefs.rate, childId: {} });
    setKids((old) => (demo ? old : []));
    setResult(null);
    setPassage(null);
    setAssessing(null);
    queryClient?.clear();
  }, [mode, kids, prefs.lang, prefs.rate, demo, setKids, queryClient]);

  /** v4: end the session on the server (best effort) and forget this parent's data on this device. */
  const logout = useCallback(async () => {
    speaker.cancel();
    await api.logout().catch(() => {});
    useAuth.getState().clear();
    clearChildrenCache();
    updatePrefs({ childId: {} });
    setLoaded(null);
    setResult(null);
    setPassage(null);
    setAssessing(null);
    queryClient?.clear();
  }, [updatePrefs, queryClient]);

  const say = useCallback((text: string) => speaker.speak(text, prefs.lang), [prefs.lang]);

  const enterDemo = useCallback(() => {
    speaker.cancel();
    setDemo(true);
  }, []);
  const exitDemo = useCallback(() => {
    speaker.cancel();
    setDemo(false);
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete("demo");
      // null state: Next.js syncs its router (useSearchParams) with a native replaceState.
      window.history.replaceState(null, "", url.toString());
    } catch {
      /* ignore */
    }
  }, []);

  const value: AppState = {
    prefs,
    updatePrefs,
    mode,
    health,
    connection,
    demo,
    enterDemo,
    exitDemo,
    chooseBrowserFallback: () => setPreferBrowser(true),
    backend,
    children: kids,
    child,
    addChild,
    selectChild,
    removeChild,
    setReadingLanguage,
    passage,
    loadPassage,
    startAssess,
    assessing,
    result,
    setResult,
    deleteAll,
    user: authUser,
    logout,
    hindiVoice: serverTts ? true : hindiVoice, // the server voice speaks Hindi even if this browser has none
    say,
  };

  const lang = prefs.lang;
  const i18n = useMemo(
    () => ({
      lang,
      t: (k: Parameters<typeof translate>[1], v?: Parameters<typeof translate>[2]) => translate(lang, k, v),
      setLang: (l: Lang) => updatePrefs({ lang: l }),
    }),
    [lang, updatePrefs],
  );

  return (
    <I18nContext.Provider value={i18n}>
      <AppContext.Provider value={value}>{content}</AppContext.Provider>
    </I18nContext.Provider>
  );
}
