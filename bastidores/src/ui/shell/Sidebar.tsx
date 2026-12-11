import { Link } from '@tanstack/react-router';
import { LogOut, PanelLeftClose, PanelLeftOpen, Save } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { NAV_GROUPS, NAV_ITEMS } from './nav';
import { usePrefs } from '../stores/prefs';
import { useSession } from '../stores/session';
import { useMediaQuery, NARROW_QUERY } from '../hooks/useMediaQuery';
import { iconProps } from '../components/icons';
import styles from './Sidebar.module.css';

const VERSION = '0.0.1';
const NO_PENDING: Readonly<Record<string, number>> = {};

/** Barra lateral (GDD 9.1): 240 px, recolhível para 64 px. */
export function Sidebar({ onSave, onExit }: { onSave: () => void; onExit: () => void }) {
  const { t } = useTranslation();
  const narrow = useMediaQuery(NARROW_QUERY);
  const pref = usePrefs((s) => s.sidebarCollapsed);
  const toggle = usePrefs((s) => s.toggleSidebar);
  const pending = useSession((s) => s.summary?.pending ?? NO_PENDING);
  const collapsed = narrow || pref;

  return (
    <aside className={[styles.sidebar, collapsed && styles.collapsed].filter(Boolean).join(' ')}>
      <div className={styles.brand}>
        <span className={styles.wordmark}>{collapsed ? t('app.name').charAt(0) : t('app.name')}</span>
        {!collapsed && <span className={`${styles.version} num`}>{t('app.version', { version: VERSION })}</span>}
      </div>

      <nav className={styles.nav} aria-label={t('shell.mainNav')}>
        {NAV_GROUPS.map((group) => (
          <div key={group}>
            <div className={styles.groupLabel} id={`nav-${group}`}>
              {t(`nav.groups.${group}`)}
            </div>
            <ul className={styles.group} aria-labelledby={`nav-${group}`}>
              {NAV_ITEMS.filter((i) => i.group === group).map((item) => {
                const Icon = item.icon;
                const label = t(`nav.items.${item.id}`);
                const count = pending[item.id] ?? 0;
                const shortcut = NAV_ITEMS.indexOf(item) + 1;
                return (
                  <li key={item.id}>
                    <Link
                      to="/game/$screen"
                      params={{ screen: item.id }}
                      className={styles.item}
                      aria-label={collapsed ? label : undefined}
                      title={collapsed ? (shortcut <= 9 ? `${label} (${shortcut})` : label) : undefined}
                    >
                      <Icon {...iconProps} />
                      <span className={styles.itemLabel}>{label}</span>
                      {count > 0 && (
                        <span className={`${styles.count} num`} aria-label={t('nav.pendingCount', { count })}>
                          {count}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className={styles.footer}>
        <button type="button" className={styles.footerButton} onClick={onSave} title={collapsed ? t('shell.saveCareer') : undefined} aria-label={collapsed ? t('shell.saveCareer') : undefined}>
          <Save {...iconProps} />
          <span className={styles.itemLabel}>{t('shell.saveCareer')}</span>
          <span className={`${styles.kbd} num`}>{t('keys.ctrlS')}</span>
        </button>
        <button type="button" className={styles.footerButton} onClick={onExit} title={collapsed ? t('shell.exitToMenu') : undefined} aria-label={collapsed ? t('shell.exitToMenu') : undefined}>
          <LogOut {...iconProps} />
          <span className={styles.itemLabel}>{t('shell.exitToMenu')}</span>
        </button>
        {!narrow && (
          <button
            type="button"
            className={styles.footerButton}
            onClick={toggle}
            aria-label={collapsed ? t('shell.expandSidebar') : undefined}
            title={collapsed ? t('shell.expandSidebar') : undefined}
            aria-expanded={!collapsed}
          >
            {collapsed ? <PanelLeftOpen {...iconProps} /> : <PanelLeftClose {...iconProps} />}
            <span className={styles.itemLabel}>{t('shell.collapseSidebar')}</span>
          </button>
        )}
      </div>
    </aside>
  );
}
