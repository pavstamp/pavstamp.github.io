import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { EmptyState, Panel, Screen, ScreenHeader } from '../../components/Screen';
import { navItem, type ScreenId } from '../../shell/nav';
import buttonStyles from '../../components/Button.module.css';

/** Tela ainda sem conteúdo: diz o que vai ter e em que fase chega. */
export function PlaceholderScreen({ id }: { id: ScreenId }) {
  const { t } = useTranslation();
  const { phase } = navItem(id);
  return (
    <Screen>
      <ScreenHeader title={t(`nav.items.${id}`)} subtitle={t(`screens.descriptions.${id}`)} />
      <Panel>
        <EmptyState
          text={t('screens.placeholder.comingIn', { phase, phaseName: t(`phases.${phase}`) })}
          action={
            <Link to="/game/$screen" params={{ screen: 'home' }} className={buttonStyles.button}>
              {t('screens.placeholder.backHome')}
            </Link>
          }
        />
      </Panel>
    </Screen>
  );
}
