// Seam (owned by Agent 1): pages tell the app shell their title and spoken message.
// The top bar shows `title` and its replay-speaker button says `speak`.
//   useScreenMeta({ title: t("practiceTitle"), speak: t("practiceSpeak") });
import { useEffect } from "react";
import { create } from "zustand";

export interface ScreenMeta {
  title: string;
  speak?: string;
}

export const useScreenMetaStore = create<{ meta: ScreenMeta; set: (m: ScreenMeta) => void }>((set) => ({
  meta: { title: "" },
  set: (meta) => set({ meta }),
}));

export function useScreenMeta(meta: ScreenMeta): void {
  const set = useScreenMetaStore((s) => s.set);
  useEffect(() => {
    set(meta);
  }, [set, meta.title, meta.speak]); // eslint-disable-line react-hooks/exhaustive-deps
}
