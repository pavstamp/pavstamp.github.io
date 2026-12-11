import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { CommandResult, PlayerView } from '../../engine';
import { Button } from '../components/Button';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { useGameActions } from '../hooks/useGameActions';
import { useEngineQuery } from '../hooks/useEngineQuery';
import { usePanel } from '../stores/panel';
import { useToasts } from '../stores/toasts';
import { formatDateShort, formatMoney } from '../format';
import styles from './Panel.module.css';

type StartKind = 'transfer' | 'loan' | 'precontract' | 'renewal';

/** O que o diretor pode fazer com este jogador agora: negociar, observar, listar. */
export function PlayerMarketActions({ player: p }: { player: PlayerView }) {
  const { t, i18n } = useTranslation();
  const { act } = useGameActions();
  const open = usePanel((s) => s.open);
  const status = useEngineQuery('marketStatus', {});
  const [confirmRelease, setConfirmRelease] = useState(false);
  const m = p.market;
  if (!status) return null;
  const money = (v: Parameters<typeof formatMoney>[0]) => formatMoney(v, t, i18n.language);

  async function start(kind: StartKind) {
    const result = await act({ type: 'startNegotiation', playerId: p.id, kind });
    openNegotiation(result);
  }

  function openNegotiation(result: CommandResult | null) {
    if (!result?.ok) return;
    const ev = result.events.find((e) => e.type === 'negotiationUpdated');
    if (ev?.type !== 'negotiationUpdated') return;
    if (ev.reaction === 'refused') useToasts.getState().push(t('negotiation.toast.refused', { player: p.name }), 'neg');
    open({ kind: 'negotiation', id: ev.negotiationId });
  }

  const listing = m.listing ?? { transfer: false, loan: false };
  const setListing = (next: { transfer: boolean; loan: boolean }) => void act({ type: 'setListing', playerId: p.id, ...next });

  return (
    <div className={styles.block}>
      <h3 className={styles.blockTitle}>{t('player.market')}</h3>
      {m.scouting && <p className={styles.muted}>{t('player.scoutingUntil', { date: formatDateShort(m.scouting.until, t) })}</p>}
      {!m.own && !status.window.open && !m.canStart.includes('free') && (
        <p className={styles.muted}>
          {status.window.opensOn ? t('market.windowClosedUntil', { date: formatDateShort(status.window.opensOn, t) }) : t('market.windowClosed')}
        </p>
      )}
      <div className={styles.actions}>
        {m.negotiationId && (
          <Button variant="primary" onClick={() => open({ kind: 'negotiation', id: m.negotiationId as string })}>
            {t('player.openNegotiation')}
          </Button>
        )}
        {m.canStart.includes('transfer') && (
          <Button variant="primary" onClick={() => void start('transfer')}>
            {t('player.makeBid')}
          </Button>
        )}
        {m.canStart.includes('free') && (
          <Button variant="primary" onClick={() => void start('transfer')}>
            {t('player.signFree')}
          </Button>
        )}
        {m.canStart.includes('loan') && <Button onClick={() => void start('loan')}>{t('player.askLoan')}</Button>}
        {m.canStart.includes('precontract') && <Button onClick={() => void start('precontract')}>{t('player.precontract')}</Button>}
        {m.canStart.includes('renewal') && (
          <Button variant="primary" onClick={() => void start('renewal')}>
            {t('player.renew')}
          </Button>
        )}
        {!m.own && (
          <Button onClick={() => void act({ type: 'setShortlist', playerId: p.id, on: !m.shortlisted })}>
            {m.shortlisted ? t('player.unshortlist') : t('player.shortlist')}
          </Button>
        )}
        {!m.own && p.knowledge < 100 && !m.scouting && (
          <Button onClick={() => void act({ type: 'scoutPlayer', playerId: p.id })} disabled={status.missions >= status.maxMissions}>
            {t('player.sendScout', { cost: money(status.missionCost) })}
          </Button>
        )}
        {m.own && !p.loan && (
          <>
            <Button onClick={() => setListing({ ...listing, transfer: !listing.transfer })}>
              {listing.transfer ? t('player.unlistTransfer') : t('player.listTransfer')}
            </Button>
            <Button onClick={() => setListing({ ...listing, loan: !listing.loan })}>{listing.loan ? t('player.unlistLoan') : t('player.listLoan')}</Button>
          </>
        )}
        {m.releaseCost !== null && (
          <Button variant="danger" onClick={() => setConfirmRelease(true)}>
            {t('player.release')}
          </Button>
        )}
      </div>
      {m.releaseCost !== null && (
        <ConfirmDialog
          open={confirmRelease}
          title={t('player.releaseTitle', { player: p.name })}
          body={t('player.releaseBody', { cost: money(m.releaseCost) })}
          confirmLabel={t('player.releaseConfirm', { player: p.name })}
          cancelLabel={t('player.releaseKeep')}
          onCancel={() => setConfirmRelease(false)}
          onConfirm={() => {
            setConfirmRelease(false);
            void act({ type: 'releasePlayer', playerId: p.id });
          }}
        />
      )}
    </div>
  );
}
