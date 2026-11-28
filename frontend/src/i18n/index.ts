import { createContext, useContext } from "react";
import { hi, type MessageKey, type Messages } from "./hi";
import { en } from "./en";

export type Lang = "hi" | "en";
export const MESSAGES: Record<Lang, Messages> = { hi, en };

export type Vars = Record<string, string | number>;
export type TFn = (key: MessageKey, vars?: Vars) => string;

export function translate(lang: Lang, key: MessageKey, vars?: Vars): string {
  let s: string = MESSAGES[lang][key] ?? hi[key];
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
  return s;
}

export interface I18nValue {
  lang: Lang;
  t: TFn;
  setLang: (l: Lang) => void;
}

export const I18nContext = createContext<I18nValue>({
  lang: "hi",
  t: (k, v) => translate("hi", k, v),
  setLang: () => {},
});

export function useI18n(): I18nValue {
  return useContext(I18nContext);
}

export type { MessageKey, Messages };
