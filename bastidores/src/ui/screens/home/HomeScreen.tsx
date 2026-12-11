import { useTranslation } from 'react-i18next';
import { toYmd } from '../../../engine';
import { Button } from '../../components/Button';
import { MonthCalendar } from '../../components/MonthCalendar';
import { EmptyState, Panel, Screen, ScreenHeader, Section } from '../../components/Screen';
import { useSession } from '../../stores/session';
import { useGameActions } from '../../hooks/useGameActions';
import styles from './HomeScreen.module.css';

const ROLES = ['president', 'coach', 'dressingRoom', 'fans', 'board'] as const;

/** Mesa do diretor. Sem clube, mostra a estrutura real com tudo vago. */
export function HomeScreen() {
  const { t } = useTranslation();
  const summary = useSession((s) => s.summary);
  const busy = useSession((s) => s.busy);
  const { advanceDays } = useGameActions();
  if (!summary) return null;
  const pendingTotal = Object.values(summary.pending).reduce((a, b) => a + b, 0);

  const subtitle = summary.club
    ? summary.club.name
    : t('screens.home.subtitleUnemployed', { season: toYmd(summary.date).year, day: summary.career.daysPlayed + 1 });

  return (
    <Screen>
      <ScreenHeader title={t('nav.items.home')} subtitle={subtitle} />

      <Section id="home-relations" label={t('screens.home.relationsTitle')} aside={t('screens.home.relationsAside')}>
        <Panel>
          <div className={styles.relations}>
            {ROLES.map((role) => (
              <div key={role} className={styles.person}>
                <span className={styles.role}>{t(`screens.home.roles.${role}`)}</span>
                <span className={styles.state}>{t('screens.home.relationsVacant')}</span>
                <div className={styles.scale} role="img" aria-label={t('screens.home.relationsScale')}>
                  {[0, 1, 2, 3, 4].map((i) => (
                    <span key={i} />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </Panel>
      </Section>

      <div className={styles.columns}>
        <Section id="home-pending" label={t('screens.home.pendingTitle')} aside={pendingTotal > 0 ? String(pendingTotal) : undefined}>
          <Panel>
            <div className={styles.tableHead} aria-hidden="true">
              <span>{t('screens.home.colDeadline')}</span>
              <span>{t('screens.home.colDecision')}</span>
            </div>
            <EmptyState
              text={t('screens.home.pendingEmpty')}
              action={
                <Button onClick={() => void advanceDays(1)} disabled={busy}>
                  {t('screens.home.pendingEmptyAction')}
                </Button>
              }
            />
          </Panel>
        </Section>

        <Section id="home-calendar" label={t('screens.home.calendarTitle')}>
          <Panel>
            <MonthCalendar date={summary.date} footer={t('screens.home.calendarEmpty')} />
          </Panel>
        </Section>
      </div>
    </Screen>
  );
}
