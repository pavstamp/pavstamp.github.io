import { useEffect, useRef, type ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { IconButton } from './Button';
import { iconProps } from './icons';
import { DUR, EASE_IN } from '../motion';
import styles from './SidePanel.module.css';

/**
 * Painel lateral de 480 px (GDD 9.1): abre por cima do conteúdo, à direita,
 * sem tirar o jogador da tela. Esc fecha; o foco volta para onde estava.
 */
export function SidePanel({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: ReactNode }) {
  const { t } = useTranslation();
  const reduced = useReducedMotion();
  const ref = useRef<HTMLElement>(null);
  const returnTo = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    returnTo.current = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      returnTo.current?.focus?.();
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.aside
          ref={ref}
          key="panel"
          className={styles.panel}
          role="dialog"
          aria-modal="false"
          aria-label={title}
          tabIndex={-1}
          initial={{ x: reduced ? 0 : 24, opacity: 0 }}
          animate={{ x: 0, opacity: 1, transition: { duration: DUR.slow, ease: EASE_IN } }}
          exit={{ x: reduced ? 0 : 24, opacity: 0, transition: { duration: DUR.slowExit, ease: EASE_IN } }}
        >
          <header className={styles.head}>
            <h2 className={`${styles.title} display`}>{title}</h2>
            <IconButton variant="ghost" label={t('common.closePanel')} shortcut={t('keys.esc')} icon={<X {...iconProps} />} onClick={onClose} />
          </header>
          <div className={styles.body}>{children}</div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
