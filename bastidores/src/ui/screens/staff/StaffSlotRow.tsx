import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { StaffRole, StaffSlot } from '../../../engine';
import { formatDateMedium, formatMoney } from '../../format';
import styles from './StaffScreen.module.css';

const DECIMAL_ROLES: readonly StaffRole[] = ['assistant', 'goalkeeperCoach', 'fitnessCoach'];

/** Efeito do cargo no jogo, com sinal (o chefe de scouting mostra dias de missão). */
export function formatImpact(role: StaffRole, value: number, locale: string): string {
  if (role === 'headScout') return String(Math.round(value));
  const decimals = DECIMAL_ROLES.includes(role) ? 1 : 0;
  return new Intl.NumberFormat(locale, { signDisplay: 'exceptZero', minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(value);
}

/** Melhor (1), pior (−1) ou igual (0) a um cargo mediano. Menos lesão e missões mais curtas são melhores. */
function impactTone(role: StaffRole, value: number): -1 | 0 | 1 {
  const better = role === 'headScout' ? 7 - value : role === 'doctor' || role === 'physio' ? -value : value;
  return better > 0.05 ? 1 : better < -0.05 ? -1 : 0;
}

/** Um cargo da comissão: quem ocupa, nível, salário e o efeito que produz. */
export function StaffSlotRow({ slot, action }: { slot: StaffSlot; action?: ReactNode }) {
  const { t, i18n } = useTranslation();
  const h = slot.holder;
  const tone = impactTone(slot.role, slot.impact);
  return (
    <div className={styles.slot}>
      <div className={styles.slotRole}>
        <span className={styles.roleTitle}>{t(`staff.roleTitles.${slot.role}`)}</span>
        <span className={[styles.impact, tone === 1 && styles.up, tone === -1 && styles.down].filter(Boolean).join(' ')}>
          {t(`staff.impact.${slot.role}`, { value: formatImpact(slot.role, slot.impact, i18n.language) })}
        </span>
      </div>
      {h ? (
        <div className={styles.holder}>
          <span className={styles.holderName}>{h.name}</span>
          <span className={styles.holderMeta}>
            <span>{t('player.age', { age: h.age })}</span>
            <span>{h.nationality}</span>
            {h.wageWeekly !== null && <span className="num">{t('common.perWeek', { value: formatMoney(h.wageWeekly, t, i18n.language) })}</span>}
            {h.contractEnd !== null && <span className="num">{t('coach.until', { date: formatDateMedium(h.contractEnd, t) })}</span>}
          </span>
        </div>
      ) : (
        <div className={styles.holder}>
          <span className={styles.vacant}>{t('staff.vacant')}</span>
          <span className={styles.holderMeta}>{t('staff.vacantHint')}</span>
        </div>
      )}
      <Level value={h?.level ?? null} />
      <div className={styles.slotAction}>{action}</div>
    </div>
  );
}

export function Level({ value }: { value: number | null }) {
  const { t } = useTranslation();
  if (value === null) return <span className={styles.level} />;
  return (
    <span className={styles.level}>
      <span className={styles.levelBar} role="meter" aria-valuemin={1} aria-valuemax={20} aria-valuenow={value} aria-label={t('staff.level', { value })}>
        <span style={{ width: `${(value / 20) * 100}%` }} />
      </span>
      <span className="num">{value}</span>
    </span>
  );
}
