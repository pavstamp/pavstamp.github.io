import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useToasts } from '../stores/toasts';
import { iconProps } from './icons';
import { DUR, EASE_IN } from '../motion';
import styles from './Toaster.module.css';

export function Toaster() {
  const { t } = useTranslation();
  const toasts = useToasts((s) => s.toasts);
  const dismiss = useToasts((s) => s.dismiss);
  const reduced = useReducedMotion();

  return (
    <div className={styles.region} role="status" aria-live="polite">
      <AnimatePresence initial={false}>
        {toasts.map((toast) => (
          <motion.div
            key={toast.id}
            className={[styles.toast, toast.tone !== 'neutral' && styles[toast.tone]].filter(Boolean).join(' ')}
            initial={{ opacity: 0, y: reduced ? 0 : 8 }}
            animate={{ opacity: 1, y: 0, transition: { duration: DUR.mid, ease: EASE_IN } }}
            exit={{ opacity: 0, transition: { duration: DUR.midExit } }}
          >
            <span className={styles.dot} aria-hidden="true" />
            <span>{toast.message}</span>
            <button type="button" className={styles.close} aria-label={t('toast.dismiss')} onClick={() => dismiss(toast.id)}>
              <X {...iconProps} size={14} />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
