'use client';

import { createContext, useContext, useMemo } from 'react';
import { translator, type Translate } from './i18n';
import { DEFAULT_LANGUAGE } from './constants';
import type { Language } from './types';

const I18nContext = createContext<{ t: Translate; language: Language }>({
  t: translator(DEFAULT_LANGUAGE),
  language: DEFAULT_LANGUAGE,
});

export function I18nProvider({ language, children }: { language: Language; children: React.ReactNode }) {
  const value = useMemo(() => ({ t: translator(language), language }), [language]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

/** Translator for the current language. */
export function useT() {
  return useContext(I18nContext);
}

/** Best guess before sign-in, when no profile is loaded yet. */
export function browserLanguage(): Language {
  if (typeof navigator === 'undefined') return DEFAULT_LANGUAGE;
  const tag = navigator.language.slice(0, 2).toLowerCase();
  return tag === 'de' || tag === 'es' || tag === 'tr' ? tag : DEFAULT_LANGUAGE;
}
