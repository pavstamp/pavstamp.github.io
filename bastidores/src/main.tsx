import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from '@tanstack/react-router';
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/geist-sans/latin-400.css';
import '@fontsource/geist-sans/latin-500.css';
import '@fontsource/geist-sans/latin-600.css';
import '@fontsource/geist-mono/latin-400.css';
import '@fontsource/geist-mono/latin-500.css';
import './ui/tokens.css';
import './ui/styles/global.css';
import { createI18n, DEFAULT_LOCALE, LOCALES, type Locale } from './app/i18n';
import { router } from './app/router';

function pickLocale(): Locale {
  const fromUrl = new URLSearchParams(window.location.search).get('lang');
  const stored = fromUrl ?? localStorage.getItem('bastidores.locale');
  return (LOCALES as readonly string[]).includes(stored ?? '') ? (stored as Locale) : DEFAULT_LOCALE;
}

async function boot() {
  const locale = pickLocale();
  const i18n = await createI18n(locale, true);
  document.documentElement.lang = i18n.language;
  const root = document.getElementById('root');
  if (!root) throw new Error('missing #root');
  createRoot(root).render(
    <StrictMode>
      <RouterProvider router={router} />
    </StrictMode>,
  );
}

void boot();
