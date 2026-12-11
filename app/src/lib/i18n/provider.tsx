"use client";

import { createContext, useContext, useEffect, useSyncExternalStore, useCallback, type ReactNode } from "react";
import { translate, translateError, formatMessage, type Locale } from "./messages";

const LanguageContext = createContext<{ locale: Locale; setLocale: (locale: Locale) => void }>({ locale: "en", setLocale: () => {} });
const storageKey = "intellectual-map-language";
let memoryLocale: Locale = "en";
const changedEvent = "intellectual-map-language-change";
function getLocale(): Locale {
  try { const saved = localStorage.getItem(storageKey); if (saved === "en" || saved === "ja") return saved; } catch { /* Use memory when storage is blocked. */ }
  return memoryLocale;
}
function subscribe(listener: () => void) {
  const sync = (event: StorageEvent) => { if (event.key === storageKey || event.key === null) listener(); };
  window.addEventListener("storage", sync);
  window.addEventListener(changedEvent, listener);
  return () => { window.removeEventListener("storage", sync); window.removeEventListener(changedEvent, listener); };
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const locale = useSyncExternalStore(subscribe, getLocale, () => "en" as Locale);
  useEffect(() => { document.documentElement.lang = locale; }, [locale]);
  function setLocale(next: Locale) {
    memoryLocale = next;
    try { localStorage.setItem(storageKey, next); } catch { /* Switching still works without persistence. */ }
    window.dispatchEvent(new Event(changedEvent));
  }
  return <LanguageContext.Provider value={{ locale, setLocale }}>
    <div className="app-language-bar"><label htmlFor="app-language">Language / 言語</label><select id="app-language" value={locale} onChange={(event) => setLocale(event.target.value === "en" ? "en" : "ja")}><option value="en">English</option><option value="ja">日本語</option></select></div>
    {children}
  </LanguageContext.Provider>;
}

export function useLanguage() {
  const { locale, setLocale } = useContext(LanguageContext);
  const t = useCallback((text: string) => translate(text, locale), [locale]);
  const errorText = useCallback((text: string) => translateError(text, locale), [locale]);
  const format = useCallback((key: string, values: Record<string, string | number>) => formatMessage(key, values, locale), [locale]);
  return { locale, setLocale, t, errorText, format, dateLocale: locale === "en" ? "en-US" : "ja-JP" };
}
