import { useMemo } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import type { Command, GameDate } from '../../engine';
import { engine } from '../../worker/client';
import { useSession } from '../stores/session';
import { useToasts } from '../stores/toasts';
import { formatDateMedium } from '../format';

/** Ações da carreira aberta, sempre via worker. Erros viram aviso traduzido. */
export function useGameActions() {
  const { t } = useTranslation();
  const navigate = useNavigate();

  return useMemo(() => {
    const fail = (code: string) => useToasts.getState().push(t(`errors.${code}`), 'neg');

    async function run(command: Command): Promise<void> {
      const session = useSession.getState();
      if (session.busy || !session.summary) return;
      session.setBusy(true);
      try {
        const response = await engine().command(command);
        if (!response.ok) return fail(response.error);
        useSession.getState().setSummary(response.value.summary);
        if (!response.value.result.ok) fail(response.value.result.error.code);
      } catch {
        fail('workerFailed');
      } finally {
        useSession.getState().setBusy(false);
      }
    }

    return {
      continueGame: () => run({ type: 'continue' }),
      advanceDays: (days: number) => run({ type: 'advanceDays', days }),

      async saveGame(): Promise<void> {
        try {
          const result = await engine().saveCareer();
          if (!result.ok) return fail(result.error);
          useToasts.getState().push(t('toast.saved', { date: formatDateMedium(result.value.gameDate as GameDate, t) }), 'pos');
        } catch {
          fail('storageUnavailable');
        }
      },

      async exitToMenu(): Promise<void> {
        await engine().closeCareer();
        useSession.getState().close();
        await navigate({ to: '/' });
      },
    };
  }, [t, navigate]);
}
