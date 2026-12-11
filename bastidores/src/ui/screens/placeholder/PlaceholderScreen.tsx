import { useTranslation } from 'react-i18next';
import { EmptyState, Panel, Screen, ScreenHeader } from '../../components/Screen';
import { navItem, type ScreenId } from '../../shell/nav';

/** Tela ainda sem conteúdo: diz o que vai ter e em que fase chega. */
export function PlaceholderScreen({ id }: { id: ScreenId }) {
  const { t } = useTranslation();
  const { phase } = navItem(id);
  return (
    <Screen>
      <ScreenHeader title={t(`nav.items.${id}`)} subtitle={t(`screens.descriptions.${id}`)} />
      <Panel>
        <EmptyState text={t('screens.placeholder.comingIn', { phase, phaseName: t(`phases.${phase}`) })} />
      </Panel>
    </Screen>
  );
}
