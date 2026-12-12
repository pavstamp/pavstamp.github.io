import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { money as coins, type Bid, type Cents, type NegotiationView, type Terms } from '../../engine';
import { Button } from '../components/Button';
import { Crest } from '../components/Crest';
import { Field, MoneyInput, Select } from '../components/Field';
import { PositionTag } from '../components/PositionTag';
import { Stars } from '../components/Stars';
import { useEngineQuery } from '../hooks/useEngineQuery';
import { useGameActions } from '../hooks/useGameActions';
import { usePanel } from '../stores/panel';
import { formatDateMedium, formatDateShort, formatMoney } from '../format';
import styles from './Panel.module.css';
import neg from './NegotiationPanel.module.css';

const INSTALLMENTS = [1, 2, 3, 4] as const;
const SELL_ON = [0, 10, 20, 30] as const;
const WAGE_SHARE = [50, 75, 100] as const;
const YEARS = [1, 2, 3, 4, 5] as const;

/** Conversa de mercado: proposta ao clube, depois termos com o jogador. */
export function NegotiationPanel({ id }: { id: string }) {
  const view = useEngineQuery('negotiation', { negotiationId: id });
  if (!view) return null;
  // A chave reinicia o formulário a cada rodada, com os valores da última resposta.
  return <NegotiationBody key={`${view.id}:${view.log.length}`} view={view} />;
}

function NegotiationBody({ view: n }: { view: NegotiationView }) {
  const { t, i18n } = useTranslation();
  const { act } = useGameActions();
  const open = usePanel((s) => s.open);
  const money = (v: Cents) => formatMoney(v, t, i18n.language);
  const ref = n.reference;
  const hasClub = n.seller !== null;
  const steps = hasClub ? (['club', 'player', 'closed'] as const) : (['player', 'closed'] as const);
  const stepIndex = n.stage === 'closed' && n.outcome !== 'signed' ? -1 : steps.indexOf(n.stage as never);

  return (
    <>
      <div className={styles.hero}>
        {n.seller && <Crest initials={n.seller.shortName} color={n.seller.primaryColor} secondary={n.seller.secondaryColor} size={40} />}
        <div className={styles.heroText}>
          <button type="button" className={`${styles.linkButton} ${styles.heroName} display`} onClick={() => open({ kind: 'player', id: n.player.id })}>
            {n.player.name}
          </button>
          <p className={styles.heroMeta}>
            {n.player.positions.map((pos) => (
              <PositionTag key={pos} position={pos} />
            ))}
            <span>{t('player.age', { age: n.player.age })}</span>
            <span>{t(`negotiation.kind.${n.kind}`)}</span>
            {n.seller && <span>{n.seller.popularName}</span>}
          </p>
        </div>
      </div>

      <div className={styles.block}>
        <ol className={neg.steps} aria-label={t('negotiation.stepsLabel')}>
          {steps.map((s, i) => (
            <li key={s} className={[neg.step, i < stepIndex && neg.stepDone, i === stepIndex && neg.stepCurrent].filter(Boolean).join(' ')}>
              {t(`negotiation.step.${s === 'closed' ? 'signed' : s}`)}
            </li>
          ))}
        </ol>
        {n.outcome && <p className={n.outcome === 'signed' ? neg.good : neg.bad}>{t(`negotiation.outcome.${n.outcome}`, { player: n.player.name })}</p>}
        {n.outcome === 'signed' && ref.joinsOn && <p className={styles.muted}>{t('negotiation.joinsOn', { date: formatDateMedium(ref.joinsOn, t) })}</p>}
        {n.stage !== 'closed' && (
          <p className={styles.muted}>
            {t('negotiation.mood', {
              who: n.stage === 'club' ? (n.seller?.popularName ?? '') : n.player.name,
              mood: t(`negotiation.moods.${n.stage === 'club' ? (n.sellerMood ?? 'calm') : n.playerMood}`),
            })}
            {' · '}
            {t('negotiation.roundsLeft', { count: n.roundsLeft })}
          </p>
        )}
      </div>

      <div className={styles.block}>
        <dl className={styles.kv}>
          <div>
            <dt>{t('player.level')}</dt>
            <dd>
              <Stars value={ref.stars[0]} max={ref.stars[1]} />
            </dd>
          </div>
          <div>
            <dt>{t('player.value')}</dt>
            <dd className="num">{money(ref.value)}</dd>
          </div>
          <div>
            <dt>{t('negotiation.currentWage')}</dt>
            <dd className="num">{ref.currentWage !== null ? t('common.perWeek', { value: money(ref.currentWage) }) : t('common.none')}</dd>
          </div>
          <div>
            <dt>{t('negotiation.marketWage')}</dt>
            <dd className="num">{t('common.perWeek', { value: money(ref.marketWage) })}</dd>
          </div>
          <div>
            <dt>{t('player.contract')}</dt>
            <dd className="num">{ref.contractEnd ? formatDateMedium(ref.contractEnd, t) : t('common.none')}</dd>
          </div>
          <div>
            <dt>{t('player.clause')}</dt>
            <dd className="num">{ref.releaseClause !== null ? money(ref.releaseClause) : t('common.none')}</dd>
          </div>
          <div>
            <dt>{t('negotiation.transferBudget')}</dt>
            <dd className="num">{money(n.budget.transfer)}</dd>
          </div>
          <div>
            <dt>{t('negotiation.wageRoom')}</dt>
            <dd className="num">{t('common.perWeek', { value: money(n.budget.wageRoom) })}</dd>
          </div>
          {n.agent && n.kind !== 'loan' && (
            <div>
              <dt>
                <button type="button" className={styles.linkButton} onClick={() => open({ kind: 'agent', id: n.agent!.id })}>
                  {t('negotiation.agentFee')}
                </button>
              </dt>
              <dd className="num">{t('negotiation.agentFeeValue', { pct: n.agent.commissionPct, amount: money(agentEstimate(n)) })}</dd>
            </div>
          )}
        </dl>
      </div>

      {n.stage === 'club' && <ClubStage n={n} money={money} act={act} />}
      {n.stage === 'player' && <PlayerStage n={n} money={money} act={act} />}

      <div className={styles.block}>
        <h3 className={styles.blockTitle}>{t('negotiation.history')}</h3>
        <ul className={neg.log}>
          {[...n.log].reverse().map((entry, i) => (
            <li key={i} className={neg.logRow}>
              <span className={`${styles.muted} num`}>{formatDateShort(entry.date, t)}</span>
              <span>
                {t(`negotiation.log.${entry.action}`, {
                  who: entry.actor === 'you' ? t('negotiation.you') : entry.actor === 'club' ? (n.seller?.popularName ?? '') : n.player.name,
                  fee: entry.fee !== null ? money(entry.fee) : '',
                  wage: entry.wage !== null ? money(entry.wage) : '',
                })}
              </span>
            </li>
          ))}
        </ul>
        {n.stage !== 'closed' && (
          <div className={styles.actions}>
            <Button variant="ghost" onClick={() => void act({ type: 'withdrawNegotiation', negotiationId: n.id })}>
              {t('negotiation.withdraw')}
            </Button>
          </div>
        )}
      </div>
    </>
  );
}

type Act = ReturnType<typeof useGameActions>['act'];

function ClubStage({ n, money, act }: { n: NegotiationView; money: (v: Cents) => string; act: Act }) {
  const { t, i18n } = useTranslation();
  const loan = n.kind === 'loan';
  const base = n.clubCounter ?? n.bid;
  const [fee, setFee] = useState<Cents | null>(base?.fee ?? (loan ? coins.cents(0) : n.reference.value));
  const [installments, setInstallments] = useState<number>(base?.installments ?? 1);
  const [sellOn, setSellOn] = useState<number>(base?.sellOnPct ?? 0);
  const [share, setShare] = useState<number>(base?.wageSharePct ?? 100);
  const over = fee !== null && fee > n.budget.transfer;
  const submit = () => {
    if (fee === null) return;
    const bid: Bid = { fee, installments: loan ? 1 : installments, sellOnPct: loan ? 0 : sellOn, wageSharePct: loan ? share : 100 };
    void act({ type: 'submitBid', negotiationId: n.id, bid });
  };
  return (
    <div className={styles.block}>
      <h3 className={styles.blockTitle}>{t(loan ? 'negotiation.loanTitle' : 'negotiation.bidTitle')}</h3>
      {n.clubCounter && (
        <div className={neg.counter}>
          <p>
            {t(loan ? 'negotiation.clubCounterLoan' : 'negotiation.clubCounter', {
              club: n.seller?.popularName ?? '',
              fee: money(n.clubCounter.fee),
              count: n.clubCounter.installments,
              share: n.clubCounter.wageSharePct,
            })}
          </p>
          <Button variant="primary" onClick={() => void act({ type: 'acceptCounter', negotiationId: n.id })}>
            {t('negotiation.acceptCounter')}
          </Button>
        </div>
      )}
      <div className={neg.form}>
        <Field label={t(loan ? 'negotiation.loanFee' : 'negotiation.fee')} hint={over ? t('errors.transferBudgetExceeded') : undefined}>
          {(id) => <MoneyInput id={id} value={fee} onChange={setFee} locale={i18n.language} invalid={over} />}
        </Field>
        {loan ? (
          <Field label={t('negotiation.wageShare')}>
            {(id) => (
              <Select id={id} value={share} onChange={(e) => setShare(Number(e.target.value))}>
                {WAGE_SHARE.map((v) => (
                  <option key={v} value={v}>
                    {t('negotiation.percent', { value: v })}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        ) : (
          <>
            <Field label={t('negotiation.installments')}>
              {(id) => (
                <Select id={id} value={installments} onChange={(e) => setInstallments(Number(e.target.value))}>
                  {INSTALLMENTS.map((v) => (
                    <option key={v} value={v}>
                      {v === 1 ? t('negotiation.upfront') : t('negotiation.installmentsN', { count: v })}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label={t('negotiation.sellOn')}>
              {(id) => (
                <Select id={id} value={sellOn} onChange={(e) => setSellOn(Number(e.target.value))}>
                  {SELL_ON.map((v) => (
                    <option key={v} value={v}>
                      {v === 0 ? t('negotiation.noSellOn') : t('negotiation.percent', { value: v })}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          </>
        )}
      </div>
      <div className={styles.actions}>
        <Button variant={n.clubCounter ? 'secondary' : 'primary'} onClick={submit} disabled={fee === null || over}>
          {t('negotiation.sendBid')}
        </Button>
      </div>
    </div>
  );
}

function PlayerStage({ n, money, act }: { n: NegotiationView; money: (v: Cents) => string; act: Act }) {
  const { t, i18n } = useTranslation();
  const base: Terms | null = n.playerCounter ?? n.terms;
  const startWage = base?.wageWeekly ?? coins.cents(Math.max(n.reference.currentWage ?? 0, n.reference.marketWage));
  const [wage, setWage] = useState<Cents | null>(startWage);
  const [bonus, setBonus] = useState<Cents | null>(base?.signingBonus ?? coins.cents(0));
  const [years, setYears] = useState<number>(base?.years ?? 3);
  const [clause, setClause] = useState<Cents | null>(base?.releaseClause ?? null);
  const over = wage !== null && wage - (n.kind === 'renewal' ? (n.reference.currentWage ?? 0) : 0) > n.budget.wageRoom;
  const submit = () => {
    if (wage === null) return;
    void act({ type: 'submitTerms', negotiationId: n.id, terms: { wageWeekly: wage, signingBonus: bonus ?? coins.cents(0), years, releaseClause: clause } });
  };
  return (
    <div className={styles.block}>
      <h3 className={styles.blockTitle}>{t('negotiation.termsTitle')}</h3>
      {n.agreed && n.kind === 'transfer' && <p className={styles.muted}>{t('negotiation.agreedFee', { fee: money(n.agreed.fee), count: n.agreed.installments })}</p>}
      {n.playerCounter && (
        <div className={neg.counter}>
          <p>
            {t('negotiation.playerCounter', {
              player: n.player.name,
              wage: money(n.playerCounter.wageWeekly),
              count: n.playerCounter.years,
              bonus: money(n.playerCounter.signingBonus),
            })}
          </p>
          <Button variant="primary" onClick={() => void act({ type: 'acceptCounter', negotiationId: n.id })}>
            {t('negotiation.acceptTerms')}
          </Button>
        </div>
      )}
      <div className={neg.form}>
        <Field label={t('negotiation.wage')} hint={over ? t('errors.wageBudgetExceeded') : undefined}>
          {(id) => <MoneyInput id={id} value={wage} onChange={setWage} locale={i18n.language} invalid={over} />}
        </Field>
        <Field label={t('negotiation.years')}>
          {(id) => (
            <Select id={id} value={years} onChange={(e) => setYears(Number(e.target.value))}>
              {YEARS.map((v) => (
                <option key={v} value={v}>
                  {t('common.years', { count: v })}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label={t('negotiation.signingBonus')}>{(id) => <MoneyInput id={id} value={bonus} onChange={setBonus} locale={i18n.language} />}</Field>
        <Field label={t('negotiation.releaseClause')} hint={t('negotiation.releaseClauseHint')}>
          {(id) => <MoneyInput id={id} value={clause} onChange={setClause} locale={i18n.language} />}
        </Field>
      </div>
      <div className={styles.actions}>
        <Button variant={n.playerCounter ? 'secondary' : 'primary'} onClick={submit} disabled={wage === null || over}>
          {t('negotiation.sendTerms')}
        </Button>
      </div>
    </div>
  );
}

/** Comissão estimada: pontos percentuais sobre a taxa e o primeiro ano de salário. */
function agentEstimate(n: NegotiationView): Cents {
  const pct = n.agent?.commissionPct ?? 0;
  const fee = n.kind === 'transfer' ? (n.agreed?.fee ?? n.bid?.fee ?? n.reference.value) : 0;
  const wage = n.terms?.wageWeekly ?? n.playerCounter?.wageWeekly ?? n.reference.marketWage;
  return coins.cents(Math.round(((fee + wage * 52) * pct) / 100));
}
