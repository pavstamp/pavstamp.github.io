import i18next, { type i18n as I18n } from 'i18next';
import { initReactI18next } from 'react-i18next';
import ptBR from '../i18n/pt-BR.json';
import en from '../i18n/en.json';

export const LOCALES = ['pt-BR', 'en'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'pt-BR';

export const resources = {
  'pt-BR': { translation: ptBR },
  en: { translation: en },
} as const;

/** Instância isolada (testes) ou a global com React (app). */
export async function createI18n(lng: Locale = DEFAULT_LOCALE, withReact = false): Promise<I18n> {
  const instance = withReact ? i18next.use(initReactI18next) : i18next.createInstance();
  await instance.init({
    lng,
    fallbackLng: DEFAULT_LOCALE,
    resources,
    interpolation: { escapeValue: false },
    returnObjects: false,
  });
  return instance;
}
