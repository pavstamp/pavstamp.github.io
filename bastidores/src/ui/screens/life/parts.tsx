import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState, Panel, Screen, ScreenHeader } from '../../components/Screen';
import styles from './life.module.css';

/** Nível de 1 a 5 em blocos. */
export function Pips({ value, max = 5, label }: { value: number; max?: number; label: string }) {
  return (
    <span className={styles.pips} role="meter" aria-valuemin={1} aria-valuemax={max} aria-valuenow={value} aria-label={label}>
      {Array.from({ length: max }, (_, i) => (
        <span key={i} className={[styles.pip, i < value && styles.pipOn].filter(Boolean).join(' ')} />
      ))}
    </span>
  );
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className={styles.stat}>
      <span className={styles.statLabel}>{label}</span>
      <span className={`${styles.statValue} num`}>{value}</span>
      {hint !== undefined && <span className={styles.statHint}>{hint}</span>}
    </div>
  );
}

export function Progress({ value, label }: { value: number; label: string }) {
  const pct = Math.round(Math.max(0, Math.min(1, value)) * 100);
  return (
    <span className={styles.progress} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={label}>
      <span style={{ width: `${pct}%` }} />
    </span>
  );
}

/** Tela sem carreira aberta: título, subtítulo e o aviso. */
export function NoClub({ title, subtitle }: { title: string; subtitle: string }) {
  const { t } = useTranslation();
  return (
    <Screen>
      <ScreenHeader title={title} subtitle={subtitle} />
      <Panel>
        <EmptyState text={t('life.noClub')} />
      </Panel>
    </Screen>
  );
}
