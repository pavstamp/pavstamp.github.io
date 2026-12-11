import { useTranslation } from 'react-i18next';
import { toYmd } from '../../../engine';
import { Button } from '../../components/Button';
import { EmptyState, Panel, Screen, ScreenHeader, Section } from '../../components/Screen';
import { useSession } from '../../stores/session';
import { useGameActions } from '../../hooks/useGameActions';

/** Mesa do diretor. Na Fase 0, só a estrutura das seções e seus estados vazios. */
export function HomeScreen() {
  const { t } = useTranslation();
  const summary = useSession((s) => s.summary);
  const busy = useSession((s) => s.busy);
  const { advanceDays } = useGameActions();
  if (!summary) return null;

  return (
    <Screen>
      <ScreenHeader
        title={t('nav.items.home')}
        subtitle={summary.club ? summary.club.name : t('screens.home.subtitleUnemployed', { season: toYmd(summary.date).year })}
      />
      <Section id="home-relations" label={t('screens.home.relationsTitle')}>
        <Panel>
          <EmptyState text={t('screens.home.relationsEmpty')} />
        </Panel>
      </Section>
      <Section id="home-pending" label={t('screens.home.pendingTitle')}>
        <Panel>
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
      <Section id="home-fixtures" label={t('screens.home.fixturesTitle')}>
        <Panel>
          <EmptyState text={t('screens.home.fixturesEmpty')} />
        </Panel>
      </Section>
    </Screen>
  );
}
