import { useCallback, type CSSProperties } from 'react';
import { Outlet, useRouterState } from '@tanstack/react-router';
import { motion, useReducedMotion } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';
import { CommandPalette } from './CommandPalette';
import { PanelHost } from '../panels/PanelHost';
import { useSession } from '../stores/session';
import { useGameActions } from '../hooks/useGameActions';
import { useGlobalShortcuts } from '../hooks/useGlobalShortcuts';
import { DUR, EASE_IN } from '../motion';
import styles from './AppShell.module.css';

/** Moldura fixa (GDD 9.1): só o conteúdo central troca e se move. */
export function AppShell() {
  const { t } = useTranslation();
  const club = useSession((s) => s.summary?.club ?? null);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const reduced = useReducedMotion();
  const actions = useGameActions();

  const onContinue = useCallback(() => void actions.continueGame(), [actions]);
  const onSave = useCallback(() => void actions.saveGame(), [actions]);
  useGlobalShortcuts({ onContinue, onSave });

  const clubStyle = club ? ({ '--club': club.primaryColor } as CSSProperties) : undefined;

  return (
    <div className={styles.app} style={clubStyle}>
      <a className={styles.skip} href="#content" onClick={(e) => { e.preventDefault(); document.getElementById('content')?.focus(); }}>
        {t('shell.skipToContent')}
      </a>
      <div className={styles.stripe} aria-hidden="true" />
      <div className={styles.body}>
        <Sidebar onSave={onSave} onExit={() => void actions.exitToMenu()} />
        <div className={styles.main}>
          <TopBar onContinue={onContinue} />
          <main id="content" className={styles.content} tabIndex={-1}>
            <motion.div
              key={pathname}
              initial={{ opacity: 0, y: reduced ? 0 : 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: DUR.slow, ease: EASE_IN }}
            >
              <Outlet />
            </motion.div>
          </main>
        </div>
      </div>
      <PanelHost />
      <CommandPalette />
    </div>
  );
}
