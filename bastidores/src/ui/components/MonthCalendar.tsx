import { useTranslation } from 'react-i18next';
import { daysInMonth, gameDate, toYmd, weekday, type GameDate } from '../../engine';
import styles from './MonthCalendar.module.css';

/** Mês do jogo em grade, com o dia atual marcado. Datas sempre do motor. */
export function MonthCalendar({ date, footer, marked }: { date: GameDate; footer?: string | undefined; marked?: ReadonlySet<number> }) {
  const { t } = useTranslation();
  const { year, month, day } = toYmd(date);
  const months = t('format.monthsLong', { returnObjects: true }) as unknown as string[];
  const weekdays = t('format.weekdaysShort', { returnObjects: true }) as unknown as string[];
  const offset = weekday(gameDate(year, month, 1));
  const total = daysInMonth(year, month);

  return (
    <div className={styles.calendar}>
      <h3 className={styles.head}>{t('format.monthYear', { month: months[month - 1], year })}</h3>
      <ol className={styles.grid}>
        {weekdays.map((w) => (
          <li key={w} className={styles.weekday} aria-hidden="true">
            {w}
          </li>
        ))}
        {Array.from({ length: offset }, (_, i) => (
          <li key={`b${i}`} className={styles.blank} aria-hidden="true" />
        ))}
        {Array.from({ length: total }, (_, i) => {
          const d = i + 1;
          const hasMatch = marked?.has(gameDate(year, month, d)) ?? false;
          const cls = [styles.day, 'num', d < day && styles.past, d === day && styles.today, hasMatch && styles.match].filter(Boolean).join(' ');
          return (
            <li key={d} className={cls} aria-current={d === day ? 'date' : undefined} title={d === day ? t('screens.home.today') : undefined}>
              {d}
            </li>
          );
        })}
      </ol>
      {footer && <p className={styles.foot}>{footer}</p>}
    </div>
  );
}
