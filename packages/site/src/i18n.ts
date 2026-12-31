import { useStore } from "./store.ts";

export type Lang = "es" | "en";
export type L = { es: string; en: string };

export const pick = (l: L | string, lang: Lang) =>
  typeof l === "string" ? l : l[lang];

/** `t({es, en})` for the current language. */
export function useT() {
  const lang = useStore((s) => s.lang);
  return (l: L | string) => pick(l, lang);
}

export function useNum() {
  const lang = useStore((s) => s.lang);
  return (n: number, digits = 0) =>
    n.toLocaleString(lang === "es" ? "es-MX" : "en-US", {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });
}
