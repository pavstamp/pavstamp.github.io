import { useMemo } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import type { Command, CommandResult, GameDate } from '../../engine';
import { engine } from '../../worker/client';
import { useSession } from '../stores/session';
import { useToasts } from '../stores/toasts';
import { usePanel } from '../stores/panel';
import { formatDateMedium } from '../format';

/** Ações da carreira aberta, sempre via worker. Erros viram aviso traduzido. */
export function useGameActions() {
  const { t } = useTranslation();
  const navigate = useNavigate();

  return useMemo(() => {
    const fail = (code: string) => useToasts.getState().push(t(`errors.${code}`), 'neg');

    async function run(command: Command): Promise<CommandResult | null> {
      const session = useSession.getState();
      if (session.busy || !session.summary) return null;
      session.setBusy(true);
      try {
        const response = await engine().command(command);
        if (!response.ok) {
          fail(response.error);
          return null;
        }
        useSession.getState().setSummary(response.value.summary);
        if (!response.value.result.ok) fail(response.value.result.error.code);
        return response.value.result;
      } catch {
        fail('workerFailed');
        return null;
      } finally {
        useSession.getState().setBusy(false);
      }
    }

    /** Depois de um jogo do clube, a súmula abre sozinha no painel lateral. */
    function showClubMatch(result: CommandResult | null) {
      if (!result?.ok) return;
      const played = result.events.filter((e) => e.type === 'matchPlayed' && e.involvesCareerClub);
      const last = played[played.length - 1];
      if (last?.type === 'matchPlayed') usePanel.getState().open({ kind: 'match', id: last.fixtureId });
    }

    return {
      continueGame: async () => showClubMatch(await run({ type: 'continue' })),
      advanceDays: async (days: number) => void (await run({ type: 'advanceDays', days })),
      advanceTo: async (date: GameDate) => void (await run({ type: 'advanceTo', date })),
      async takeJob(clubId: string): Promise<boolean> {
        const result = await run({ type: 'takeJob', clubId });
        return result?.ok === true;
      },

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
        usePanel.getState().close();
        useSession.getState().close();
        await navigate({ to: '/' });
      },
    };
  }, [t, navigate]);
}
