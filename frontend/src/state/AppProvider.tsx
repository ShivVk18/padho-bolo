import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import type { AssessResult, Child, ChildCreate, Passage, ReadingLanguage } from "@contracts/types";
import { pollHealth, type HealthState } from "@/lib/api";
import { clearLocalData } from "@/lib/db";
import { decideMode, isDemoUrl, storageScope } from "@/lib/mode";
import { clearPrefs, loadPrefs, savePrefs, DEFAULT_PREFS, type Prefs } from "@/lib/prefs";
import { demoBackend, localBackend, serverBackend, type Backend } from "@/lib/service";
import { speaker } from "@/lib/tts";
import { I18nContext, translate, type Lang } from "@/i18n";
import { AppContext, type AppState } from "./context";

const BACKENDS: Record<Backend["kind"], Backend> = { server: serverBackend, local: localBackend, demo: demoBackend };

function initialDemo(): boolean {
  try {
    return isDemoUrl(window.location.search);
  } catch {
    return false;
  }
}

export function AppProvider({
  children: content,
  pollHealthFn = pollHealth,
}: {
  children: ReactNode;
  pollHealthFn?: typeof pollHealth;
}) {
  const [prefs, setPrefs] = useState<Prefs>(loadPrefs);
  const [demo, setDemo] = useState<boolean>(initialDemo);
  const [health, setHealth] = useState<HealthState>({ kind: "unknown" });
  const [preferBrowser, setPreferBrowser] = useState(false);
  const [loaded, setLoaded] = useState<{ kind: Backend["kind"]; list: Child[] } | null>(null);
  const [passage, setPassage] = useState<Passage | null>(null);
  const [assessing, setAssessing] = useState<Promise<AssessResult> | null>(null);
  const [result, setResult] = useState<AssessResult | null>(null);
  const [hindiVoice, setHindiVoice] = useState<boolean | null>(null);

  const mode = decideMode({ demo, health, preferBrowser });
  const backend: Backend = BACKENDS[mode === "demo" ? "demo" : mode === "server" ? "server" : "local"];
  const scope = storageScope(mode);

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
    return pollHealthFn(setHealth);
  }, [demo, pollHealthFn]);

  // Speech settings follow prefs.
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

  // (Re)load children whenever the storage engine changes.
  const backendKind = mode === "waiting" || mode === "checking" ? null : backend.kind;
  useEffect(() => {
    if (!backendKind) return;
    let alive = true;
    BACKENDS[backendKind]
      .listChildren()
      .then((list) => alive && setLoaded({ kind: backendKind, list }))
      .catch(() => alive && setLoaded({ kind: backendKind, list: [] }));
    return () => {
      alive = false;
    };
  }, [backendKind]);
  const kids = loaded && loaded.kind === backendKind ? loaded.list : null;
  const setKids = useCallback(
    (fn: (old: Child[]) => Child[]) => {
      if (backendKind) setLoaded((old) => ({ kind: backendKind, list: fn(old && old.kind === backendKind ? old.list : []) }));
    },
    [backendKind],
  );

  const child = useMemo<Child | null>(() => {
    if (!kids || kids.length === 0) return null;
    if (scope === "demo") return kids[0];
    const id = prefs.childId[scope];
    return kids.find((k) => k.id === id) ?? kids[kids.length - 1];
  }, [kids, scope, prefs.childId]);

  const addChild = useCallback(
    async (c: ChildCreate) => {
      const created = await backend.createChild(c);
      setKids((old) => [...old.filter((k) => k.id !== created.id), created]);
      if (scope !== "demo") updatePrefs({ childId: { [scope]: created.id } });
      return created;
    },
    [backend, scope, updatePrefs, setKids],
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
    clearPrefs();
    setPrefs({ ...DEFAULT_PREFS, lang: prefs.lang, rate: prefs.rate, childId: {} });
    savePrefs({ ...DEFAULT_PREFS, lang: prefs.lang, rate: prefs.rate, childId: {} });
    setKids((old) => (demo ? old : []));
    setResult(null);
    setPassage(null);
    setAssessing(null);
  }, [mode, kids, prefs.lang, prefs.rate, demo, setKids]);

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
    demo,
    enterDemo,
    exitDemo,
    chooseBrowserFallback: () => setPreferBrowser(true),
    backend,
    children: kids,
    child,
    addChild,
    setReadingLanguage,
    passage,
    loadPassage,
    startAssess,
    assessing,
    result,
    setResult,
    deleteAll,
    hindiVoice,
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
