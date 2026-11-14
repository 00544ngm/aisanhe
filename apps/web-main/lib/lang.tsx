'use client';

import * as React from 'react';
import { DICT, type Lang } from './content';

type LangContextValue = {
  lang: Lang;
  setLang: (lang: Lang) => void;
  d: (typeof DICT)[Lang];
};

const LangContext = React.createContext<LangContextValue | null>(null);

const STORAGE_KEY = 'wangpai.lang';

/**
 * Language provider.
 *
 * The original bundle exposes a `LanguageProvider` with the same
 * English / 中文 dictionary split; the footer switcher writes the choice and the
 * whole tree re-renders from the selected dictionary.
 */
export function LanguageProvider({
  initialLang = '中文',
  children,
}: {
  initialLang?: Lang;
  children: React.ReactNode;
}) {
  const [lang, setLangState] = React.useState<Lang>(initialLang);

  React.useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === 'English' || saved === '中文') setLangState(saved);
    } catch {
      /* ignore */
    }
  }, []);

  const setLang = React.useCallback((next: Lang) => {
    setLangState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* ignore */
    }
  }, []);

  const value = React.useMemo<LangContextValue>(
    () => ({ lang, setLang, d: DICT[lang] }),
    [lang, setLang],
  );

  return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
}

export function useLang(): LangContextValue {
  const ctx = React.useContext(LangContext);
  if (!ctx) throw new Error('useLang must be used inside LanguageProvider');
  return ctx;
}
