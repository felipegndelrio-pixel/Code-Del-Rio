// Contexto de idioma. Fora do Provider vale PT (componentes e testes antigos seguem iguais).
import { createContext, Fragment, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { setActiveLocale } from './active';
import { formatters, type Formatters } from './format';
import { loadLocale, translator, type MessageKey, type MessageVars } from './index';
import { DEFAULT_LOCALE, htmlLang, resolveLocale, saveLocale, type Locale } from './locale';

export interface I18n {
  locale: Locale;
  t: (key: MessageKey, vars?: MessageVars) => string;
  fmt: Formatters;
  setLocale: (locale: Locale) => void;
}

const make = (locale: Locale, setLocale: (l: Locale) => void): I18n => ({ locale, t: translator(locale), fmt: formatters(locale), setLocale });

const I18nCtx = createContext<I18n>(make(DEFAULT_LOCALE, () => {}));

const browserStorage = () => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
};

/** Idioma inicial: ?lang= (vale para a visita; não grava em / e /entrar) → preferência salva → PT. */
export function initialLocale(): Locale {
  if (typeof window === 'undefined') return DEFAULT_LOCALE;
  return resolveLocale(window.location.search, browserStorage(), window.location.pathname);
}

export function I18nProvider({ children, locale: fixed }: { children: ReactNode; locale?: Locale }) {
  const [locale, setState] = useState<Locale>(() => fixed ?? initialLocale());
  const setLocale = useCallback((l: Locale) => {
    saveLocale(l, browserStorage());
    // O dicionário EN é baixado sob demanda; só troca depois de carregado.
    void loadLocale(l).then(() => setState(l));
  }, []);
  useEffect(() => {
    if (typeof document !== 'undefined') document.documentElement.lang = htmlLang(locale);
  }, [locale]);
  // Código fora de componentes (units.ts, domínio) lê o idioma ativo; definido antes dos filhos renderizarem.
  setActiveLocale(locale);
  const value = useMemo(() => make(locale, setLocale), [locale, setLocale]);
  // key={locale}: trocar o idioma remonta a árvore, para nada ficar com texto do idioma anterior.
  return (
    <I18nCtx.Provider value={value}>
      <Fragment key={locale}>{children}</Fragment>
    </I18nCtx.Provider>
  );
}

export const useI18n = () => useContext(I18nCtx);
