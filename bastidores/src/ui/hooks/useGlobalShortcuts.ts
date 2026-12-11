import { useEffect } from 'react';
import { useNavigate, useRouter } from '@tanstack/react-router';
import { NAV_ITEMS } from '../shell/nav';
import { usePalette } from '../stores/palette';

export interface ShortcutHandlers {
  onContinue: () => void;
  onSave: () => void;
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  return ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
}

function isInteractive(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return isTypingTarget(target) || ['BUTTON', 'A', 'SUMMARY'].includes(target.tagName) || target.getAttribute('role') === 'button';
}

/**
 * Atalhos (GDD 9.3): Espaço = Continuar, Ctrl+K = busca,
 * Alt+←/→ = voltar/avançar, 1 a 9 = itens da barra lateral, Ctrl+S = salvar.
 */
export function useGlobalShortcuts({ onContinue, onSave }: ShortcutHandlers): void {
  const navigate = useNavigate();
  const router = useRouter();

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (document.querySelector('dialog[open]') && !(e.key === 'k' && (e.ctrlKey || e.metaKey))) return;
      const mod = e.ctrlKey || e.metaKey;

      if (mod && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        usePalette.getState().setOpen(!usePalette.getState().open);
        return;
      }
      if (mod && e.key.toLowerCase() === 's') {
        e.preventDefault();
        onSave();
        return;
      }
      if (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        e.preventDefault();
        if (e.key === 'ArrowLeft') router.history.back();
        else router.history.forward();
        return;
      }
      if (mod || e.altKey || e.repeat) return;

      if (e.key === ' ' && !isInteractive(e.target)) {
        e.preventDefault();
        onContinue();
        return;
      }
      if (/^[1-9]$/.test(e.key) && !isTypingTarget(e.target)) {
        const item = NAV_ITEMS[Number(e.key) - 1];
        if (item) {
          e.preventDefault();
          void navigate({ to: '/game/$screen', params: { screen: item.id } });
        }
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [navigate, router, onContinue, onSave]);
}
