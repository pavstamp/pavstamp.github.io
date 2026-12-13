import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { WorkKind, WorkQuoteView, WorkView } from '../../../engine';
import { Button } from '../../components/Button';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { Panel, Screen, ScreenHeader, Section } from '../../components/Screen';
import { useEngineQuery } from '../../hooks/useEngineQuery';
import { useGameActions } from '../../hooks/useGameActions';
import { formatDateShort, formatMoney } from '../../format';
import { useSession } from '../../stores/session';
import { NoClub, Pips, Progress, Stat } from '../life/parts';
import styles from '../life/life.module.css';

/** Estrutura (GDD 7.4): níveis, efeitos e obras com custo, prazo e aprovação. */
export function FacilitiesScreen() {
  const { t, i18n } = useTranslation();
  const view = useEngineQuery('facilities', {});
  const { act } = useGameActions();
  const busy = useSession((s) => s.busy);
  const [confirm, setConfirm] = useState<WorkQuoteView | null>(null);
  if (view === undefined) return null;
  if (view === null) return <NoClub title={t('nav.items.facilities')} subtitle={t('facilities.subtitle')} />;
  const money = (v: Parameters<typeof formatMoney>[0]) => formatMoney(v, t, i18n.language);

  const workLine = (w: WorkView) => (
    <div className={styles.rowMain}>
      <Progress value={w.progress} label={t('facilities.progress')} />
      <span className={styles.meta}>
        <span>{t('facilities.until', { date: formatDateShort(w.endsOn, t) })}</span>
        <span className="num">{t('facilities.paid', { paid: w.paidMonths, months: w.months, monthly: money(w.monthlyCost) })}</span>
      </span>
    </div>
  );

  const quoteAction = (q: WorkQuoteView | null) =>
    q ? (
      <div className={styles.actions}>
        <span className={styles.meta}>
          <span className="num">{money(q.totalCost)}</span>
          <span>{t('facilities.months', { count: q.months })}</span>
          {q.needsApproval && <span className={styles.warn}>{t('facilities.needsApproval')}</span>}
          {q.blocked && <span>{t(`errors.${q.blocked}`)}</span>}
        </span>
        <Button variant="secondary" disabled={busy || q.blocked !== null} onClick={() => setConfirm(q)}>
          {q.kind === 'expansion' ? t('facilities.startExpansion') : t('facilities.startWork', { level: q.toLevel })}
        </Button>
      </div>
    ) : (
      <span className={styles.meta}>{t('facilities.maxed')}</span>
    );

  const kindName = (k: WorkKind) => t(`facilities.kinds.${k}`);

  return (
    <Screen>
      <ScreenHeader title={t('nav.items.facilities')} subtitle={t('facilities.subtitle')} />
      <div className={styles.stats}>
        <Stat label={t('facilities.stadium')} value={view.stadium.name} hint={t('facilities.capacity', { value: view.stadium.capacity.toLocaleString(i18n.language) })} />
        <Stat
          label={t('facilities.attendance')}
          value={view.stadium.averageAttendance !== null ? view.stadium.averageAttendance.toLocaleString(i18n.language) : t('common.none')}
          hint={t('facilities.attendanceHint')}
        />
        <Stat label={t('facilities.works')} value={t('facilities.worksValue', { n: view.works.length, max: view.maxWorks })} hint={t('facilities.balance', { value: money(view.balance) })} />
      </div>

      <Section id="facilities-levels" label={t('facilities.levels')}>
        <Panel>
          {view.rows.map((r) => (
            <div key={r.kind} className={styles.row}>
              <div className={styles.rowMain}>
                <span className={styles.rowTitle}>{kindName(r.kind)}</span>
                <span className={styles.meta}>
                  <Pips value={r.level} label={t('facilities.levelOf', { value: r.level })} />
                  <span className={r.effectPct > 0 ? styles.pos : r.effectPct < 0 ? styles.neg : undefined}>
                    {t(`facilities.effects.${r.kind}`, { value: new Intl.NumberFormat(i18n.language, { signDisplay: 'exceptZero' }).format(r.effectPct) })}
                  </span>
                </span>
              </div>
              {r.work ? workLine(r.work) : quoteAction(r.quote)}
            </div>
          ))}
        </Panel>
      </Section>

      <Section id="facilities-expansion" label={t('facilities.expansionTitle')}>
        <Panel>
          <div className={styles.row}>
            <div className={styles.rowMain}>
              <span className={styles.rowTitle}>{t('facilities.kinds.expansion')}</span>
              <span className={styles.meta}>
                {view.expansion.quote && <span>{t('facilities.seats', { value: view.expansion.quote.seats.toLocaleString(i18n.language) })}</span>}
                <span>{t('facilities.expansionHint')}</span>
              </span>
            </div>
            {view.expansion.work ? workLine(view.expansion.work) : quoteAction(view.expansion.quote)}
          </div>
        </Panel>
      </Section>

      <ConfirmDialog
        open={confirm !== null}
        title={confirm ? t('facilities.confirmTitle', { work: kindName(confirm.kind) }) : ''}
        body={
          confirm
            ? t(confirm.needsApproval ? 'facilities.confirmBodyBoard' : 'facilities.confirmBody', {
                cost: money(confirm.totalCost),
                months: confirm.months,
              })
            : ''
        }
        confirmLabel={confirm ? t('facilities.confirmStart', { work: kindName(confirm.kind) }) : ''}
        cancelLabel={t('facilities.notNow')}
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          const q = confirm;
          setConfirm(null);
          if (q) void act({ type: 'startWork', kind: q.kind });
        }}
      />
    </Screen>
  );
}
