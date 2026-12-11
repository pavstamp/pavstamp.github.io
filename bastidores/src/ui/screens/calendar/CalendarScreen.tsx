import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { daysInMonth, gameDate, toYmd, weekday, type CalendarDay, type GameDate } from '../../../engine';
import { Button, IconButton } from '../../components/Button';
import { Crest } from '../../components/Crest';
import { Panel, Screen, ScreenHeader } from '../../components/Screen';
import { iconProps } from '../../components/icons';
import { useEngineQuery } from '../../hooks/useEngineQuery';
import { useGameActions } from '../../hooks/useGameActions';
import { usePanel } from '../../stores/panel';
import { useSession } from '../../stores/session';
import { formatDateMedium } from '../../format';
import styles from './CalendarScreen.module.css';

/** Calendário (GDD 9.2): mês em grade, jogos do clube e "simular até". */
export function CalendarScreen() {
  const { t } = useTranslation();
  const summary = useSession((s) => s.summary);
  const busy = useSession((s) => s.busy);
  const openPanel = usePanel((s) => s.open);
  const { advanceTo } = useGameActions();
  const today = summary?.date ?? (0 as GameDate);
  const now = toYmd(today);
  const [view, setView] = useState({ year: now.year, month: now.month });
  const [selected, setSelected] = useState<GameDate | null>(null);

  const first = gameDate(view.year, view.month, 1);
  const total = daysInMonth(view.year, view.month);
  const last = gameDate(view.year, view.month, total);
  const days = useEngineQuery('calendar', { from: first, to: last });
  const byDate = useMemo(() => new Map((days ?? []).map((d) => [d.date as number, d])), [days]);

  if (!summary) return null;
  const clubId = summary.club?.id ?? null;
  const months = t('format.monthsLong', { returnObjects: true }) as unknown as string[];
  const weekdays = t('format.weekdaysShort', { returnObjects: true }) as unknown as string[];
  const offset = weekday(first);
  const shift = (delta: number) => {
    const m = view.month - 1 + delta;
    setView({ year: view.year + Math.floor(m / 12), month: ((m % 12) + 12) % 12 + 1 });
  };
  const canSimulate = selected !== null && selected > today && selected - today <= 366;

  return (
    <Screen>
      <ScreenHeader
        title={t('nav.items.calendar')}
        subtitle={clubId ? t('calendar.subtitle') : t('calendar.subtitleAll')}
        actions={
          <Button variant="primary" disabled={!canSimulate || busy} onClick={() => selected && void advanceTo(selected)}>
            {canSimulate && selected ? t('calendar.simulateTo', { date: formatDateMedium(selected, t) }) : t('calendar.pickDay')}
          </Button>
        }
      />
      <Panel>
        <div className={styles.head}>
          <IconButton variant="ghost" label={t('common.prevMonth')} icon={<ChevronLeft {...iconProps} />} onClick={() => shift(-1)} />
          <h2 className={`${styles.month} display`}>{t('format.monthYear', { month: months[view.month - 1], year: view.year })}</h2>
          <IconButton variant="ghost" label={t('common.nextMonth')} icon={<ChevronRight {...iconProps} />} onClick={() => shift(1)} />
        </div>
        <div className={styles.weekdays} aria-hidden="true">
          {weekdays.map((w) => (
            <span key={w}>{w}</span>
          ))}
        </div>
        <ol className={styles.grid} aria-label={t('calendar.gridLabel')}>
          {Array.from({ length: offset }, (_, i) => (
            <li key={`b${i}`} className={styles.blank} aria-hidden="true" />
          ))}
          {Array.from({ length: total }, (_, i) => {
            const date = gameDate(view.year, view.month, i + 1);
            const day = byDate.get(date);
            const isToday = date === today;
            const isSelected = date === selected;
            const cls = [styles.day, date < today && styles.past, isToday && styles.today, isSelected && styles.selected].filter(Boolean).join(' ');
            return (
              <li key={i} className={cls}>
                <button
                  type="button"
                  className={styles.dayButton}
                  onClick={() => setSelected(date)}
                  aria-pressed={isSelected}
                  aria-current={isToday ? 'date' : undefined}
                  aria-label={formatDateMedium(date, t)}
                >
                  <span className={`${styles.number} num`}>{i + 1}</span>
                </button>
                {day && <DayContent day={day} clubId={clubId} onOpen={(id) => openPanel({ kind: 'match', id })} />}
              </li>
            );
          })}
        </ol>
      </Panel>
    </Screen>
  );
}

function DayContent({ day, clubId, onOpen }: { day: CalendarDay; clubId: string | null; onOpen: (fixtureId: string) => void }) {
  const { t } = useTranslation();
  if (!clubId) {
    return <span className={styles.count}>{t('calendar.matchesCount', { count: day.fixtures.length })}</span>;
  }
  return (
    <>
      {day.fixtures.map((f) => {
        const home = f.home.id === clubId;
        const opp = home ? f.away : f.home;
        const score = f.score ? (home ? f.score : ([f.score[1], f.score[0]] as const)) : null;
        const result = score ? (score[0] > score[1] ? 'W' : score[0] < score[1] ? 'L' : 'D') : null;
        const content = (
          <>
            <Crest initials={opp.shortName} color={opp.primaryColor} secondary={opp.secondaryColor} size={16} />
            <span className={styles.opp}>{opp.shortName}</span>
            <span className={styles.venue}>{home ? t('common.home') : t('common.away')}</span>
            {score && <span className={`${styles.result} ${result ? styles[`r_${result}`] : ''} num`}>{`${score[0]}–${score[1]}`}</span>}
          </>
        );
        return f.score ? (
          <button key={f.id} type="button" className={styles.match} onClick={() => onOpen(f.id)} aria-label={t('matches.openReport', { home: f.home.name, away: f.away.name })}>
            {content}
          </button>
        ) : (
          <span key={f.id} className={styles.match}>
            {content}
          </span>
        );
      })}
    </>
  );
}
