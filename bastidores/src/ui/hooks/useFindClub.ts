import { useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { useSession } from '../stores/session';

/**
 * Caminho para conseguir um clube: no primeiro emprego, a escolha livre;
 * depois, vagas e propostas em Meu perfil (GDD 3.3).
 */
export function useFindClub(): { label: string; go: () => void } {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const firstJob = useSession((s) => s.summary?.director.firstJob ?? true);
  return firstJob
    ? { label: t('squad.noClubAction'), go: () => void navigate({ to: '/game/club-select' }) }
    : { label: t('squad.noClubFind'), go: () => void navigate({ to: '/game/$screen', params: { screen: 'profile' } }) };
}
