import { useDeferredValue, useMemo, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import {
  POSITIONS,
  toYmd,
  gameDate,
  type Cents,
  type MarketSearchParams,
  type MarketStatus,
  type NegotiationSummary,
  type OfferView,
  type Position,
  type TransferView,
} from '../../../engine';
import { Button } from '../../components/Button';
import { Crest } from '../../components/Crest';
import { DataTable, columnHelper, type Columns } from '../../components/DataTable';
import { Field, MoneyInput, Select, TextInput } from '../../components/Field';
import { PositionTag } from '../../components/PositionTag';
import { EmptyState, Panel, Screen, ScreenHeader } from '../../components/Screen';
import { Tabs } from '../../components/Tabs';
import { useEngineQuery } from '../../hooks/useEngineQuery';
import { useGameActions } from '../../hooks/useGameActions';
import { usePanel } from '../../stores/panel';
import { formatDateShort, formatMoney } from '../../format';
import { playerColumns } from './playerColumns';
import styles from './Market.module.css';

type Tab = 'search' | 'shortlist' | 'negotiations' | 'offers' | 'transfers';
const STAR_STEPS = [0, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5] as const;

export function MarketScreen() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const status = useEngineQuery('marketStatus', {});
  const [tab, setTab] = useState<Tab>('search');
  const money = (v: Cents) => formatMoney(v, t, i18n.language);

  if (status === null) {
    return (
      <Screen>
        <ScreenHeader title={t('nav.items.market')} />
        <Panel>
          <EmptyState text={t('market.noClub')} action={<Button onClick={() => void navigate({ to: '/game/club-select' })}>{t('squad.noClubAction')}</Button>} />
        </Panel>
      </Screen>
    );
  }
  if (!status) return null;

  return (
    <Screen>
      <ScreenHeader title={t('nav.items.market')} subtitle={windowText(status, t)} actions={<BudgetStrip status={status} money={money} />} />
      <div className={styles.layout}>
        <Tabs<Tab>
          label={t('market.tabsLabel')}
          value={tab}
          onChange={setTab}
          items={[
            { id: 'search', label: t('market.tabs.search') },
            { id: 'shortlist', label: t('market.tabs.shortlist'), count: status.shortlist },
            { id: 'negotiations', label: t('market.tabs.negotiations'), count: status.openNegotiations },
            { id: 'offers', label: t('market.tabs.offers'), count: status.pendingOffers },
            { id: 'transfers', label: t('market.tabs.transfers') },
          ]}
        />
        <div role="tabpanel" aria-labelledby={`tab-${tab}`}>
          {tab === 'search' && <SearchTab money={money} />}
          {tab === 'shortlist' && <ShortlistTab money={money} />}
          {tab === 'negotiations' && <NegotiationsTab money={money} />}
          {tab === 'offers' && <OffersTab money={money} />}
          {tab === 'transfers' && <TransfersTab money={money} />}
        </div>
      </div>
    </Screen>
  );
}

function windowText(status: MarketStatus, t: ReturnType<typeof useTranslation>['t']): string {
  const w = status.window;
  if (w.open && w.closesOn) return t('market.windowOpenUntil', { date: formatDateShort(w.closesOn, t) });
  if (w.opensOn) return t('market.windowClosedUntil', { date: formatDateShort(w.opensOn, t) });
  return t('market.windowClosed');
}

function BudgetStrip({ status, money }: { status: MarketStatus; money: (v: Cents) => string }) {
  const { t } = useTranslation();
  const room = (status.wageBudgetWeekly - status.wageBillWeekly) as Cents;
  return (
    <dl className={styles.budget}>
      <div>
        <dt>{t('market.budget.transfer')}</dt>
        <dd className="num">{money(status.transferBudget)}</dd>
      </div>
      <div>
        <dt>{t('market.budget.wageRoom')}</dt>
        <dd className="num">{t('common.perWeek', { value: money(room) })}</dd>
      </div>
      <div>
        <dt>{t('market.budget.squad')}</dt>
        <dd className="num">{t('market.budget.squadValue', { size: status.squadSize, max: status.maxSquad })}</dd>
      </div>
    </dl>
  );
}

function SearchTab({ money }: { money: (v: Cents) => string }) {
  const { t, i18n } = useTranslation();
  const openPanel = usePanel((s) => s.open);
  const panel = usePanel((s) => s.target);
  const summaryYear = useEngineQuery('summary', {});
  const clubs = useEngineQuery('clubOptions', {});
  const [text, setText] = useState('');
  const [position, setPosition] = useState<Position | ''>('');
  const [ageMin, setAgeMin] = useState('');
  const [ageMax, setAgeMax] = useState('');
  const [valueMax, setValueMax] = useState<Cents | null>(null);
  const [wageMax, setWageMax] = useState<Cents | null>(null);
  const [contractYear, setContractYear] = useState('');
  const [club, setClub] = useState('');
  const [minStars, setMinStars] = useState('0');

  const params = useMemo<MarketSearchParams>(() => {
    const p: { -readonly [K in keyof MarketSearchParams]: MarketSearchParams[K] } = {};
    if (text.trim()) p.text = text.trim();
    if (position) p.position = position;
    if (ageMin) p.ageMin = Number(ageMin);
    if (ageMax) p.ageMax = Number(ageMax);
    if (valueMax !== null) p.valueMax = valueMax;
    if (wageMax !== null) p.wageMax = wageMax;
    if (contractYear) p.contractEndsBy = gameDate(Number(contractYear), 12, 31);
    if (club) p.clubId = club;
    if (Number(minStars) > 0) p.minStars = Number(minStars);
    return p;
  }, [text, position, ageMin, ageMax, valueMax, wageMax, contractYear, club, minStars]);
  const deferred = useDeferredValue(params);
  const result = useEngineQuery('marketSearch', deferred);
  const columns = useMemo(() => playerColumns(t, money), [t, i18n.language]);
  const year = summaryYear ? toYmd(summaryYear.date).year : 2026;
  const ages = Array.from({ length: 22 }, (_, i) => 16 + i);

  return (
    <Panel>
      <div className={styles.filters}>
        <Field label={t('market.filters.name')} className={styles.filterWide}>{(id) => <TextInput id={id} value={text} onChange={(e) => setText(e.target.value)} />}</Field>
        <Field label={t('market.filters.position')}>
          {(id) => (
            <Select id={id} value={position} onChange={(e) => setPosition(e.target.value as Position | '')}>
              <option value="">{t('market.filters.any')}</option>
              {POSITIONS.map((pos) => (
                <option key={pos} value={pos}>
                  {t(`positions.long.${pos}`)}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label={t('market.filters.ageMin')}>
          {(id) => (
            <Select id={id} value={ageMin} onChange={(e) => setAgeMin(e.target.value)}>
              <option value="">{t('market.filters.any')}</option>
              {ages.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label={t('market.filters.ageMax')}>
          {(id) => (
            <Select id={id} value={ageMax} onChange={(e) => setAgeMax(e.target.value)}>
              <option value="">{t('market.filters.any')}</option>
              {ages.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label={t('market.filters.valueMax')}>{(id) => <MoneyInput id={id} value={valueMax} onChange={setValueMax} locale={i18n.language} />}</Field>
        <Field label={t('market.filters.wageMax')}>{(id) => <MoneyInput id={id} value={wageMax} onChange={setWageMax} locale={i18n.language} />}</Field>
        <Field label={t('market.filters.contract')}>
          {(id) => (
            <Select id={id} value={contractYear} onChange={(e) => setContractYear(e.target.value)}>
              <option value="">{t('market.filters.any')}</option>
              {[0, 1, 2].map((d) => (
                <option key={d} value={year + d}>
                  {t('market.filters.contractUntil', { year: year + d })}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label={t('market.filters.club')}>
          {(id) => (
            <Select id={id} value={club} onChange={(e) => setClub(e.target.value)}>
              <option value="">{t('market.filters.anyClub')}</option>
              <option value="free">{t('market.filters.freeAgents')}</option>
              {(clubs ?? [])
                .slice()
                .sort((a, b) => a.popularName.localeCompare(b.popularName))
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.popularName}
                  </option>
                ))}
            </Select>
          )}
        </Field>
        <Field label={t('market.filters.minLevel')}>
          {(id) => (
            <Select id={id} value={minStars} onChange={(e) => setMinStars(e.target.value)}>
              {STAR_STEPS.map((s) => (
                <option key={s} value={s}>
                  {s === 0 ? t('market.filters.any') : t('market.filters.starsMin', { value: s })}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>
      <div className={styles.resultBar}>
        <span>{result ? t('market.results', { count: result.total, shown: result.rows.length }) : t('common.loading')}</span>
        <span>{t('market.rangeHint')}</span>
      </div>
      <DataTable
        data={result?.rows ?? []}
        columns={columns}
        label={t('market.searchLabel')}
        getRowId={(r) => r.id}
        onRowClick={(r) => openPanel({ kind: 'player', id: r.id })}
        selectedId={panel?.kind === 'player' ? panel.id : null}
        maxHeight={560}
        empty={<EmptyState text={t('market.noResults')} />}
      />
    </Panel>
  );
}

function ShortlistTab({ money }: { money: (v: Cents) => string }) {
  const { t, i18n } = useTranslation();
  const rows = useEngineQuery('shortlist', {});
  const openPanel = usePanel((s) => s.open);
  const panel = usePanel((s) => s.target);
  const columns = useMemo(() => playerColumns(t, money), [t, i18n.language]);
  if (!rows) return null;
  return (
    <Panel>
      {rows.length === 0 ? (
        <EmptyState text={t('market.shortlistEmpty')} />
      ) : (
        <DataTable
          data={rows}
          columns={columns}
          label={t('market.tabs.shortlist')}
          getRowId={(r) => r.id}
          onRowClick={(r) => openPanel({ kind: 'player', id: r.id })}
          selectedId={panel?.kind === 'player' ? panel.id : null}
        />
      )}
    </Panel>
  );
}

const negCol = columnHelper<NegotiationSummary>();

function NegotiationsTab({ money }: { money: (v: Cents) => string }) {
  const { t, i18n } = useTranslation();
  const rows = useEngineQuery('negotiations', {});
  const openPanel = usePanel((s) => s.open);
  const panel = usePanel((s) => s.target);
  const columns = useMemo<Columns<NegotiationSummary>>(
    () => [
      negCol.accessor((r) => r.player.positions[0] ?? 'CM', {
        id: 'pos',
        header: () => t('squad.col.pos'),
        cell: (c) => <PositionTag position={c.row.original.player.positions[0] ?? 'CM'} />,
        meta: { width: '44px' },
      }),
      negCol.accessor((r) => r.player.name, {
        id: 'name',
        header: () => t('squad.col.name'),
        cell: (c) => <span className={styles.nameText}>{c.getValue()}</span>,
        meta: { width: 'minmax(160px, 1.4fr)' },
        sortFn: 'text',
      }),
      negCol.accessor('kind', { header: () => t('market.col.kind'), cell: (c) => t(`negotiation.kind.${c.getValue()}`), meta: { width: '120px' } }),
      negCol.accessor((r) => r.seller?.popularName ?? '', {
        id: 'seller',
        header: () => t('market.col.club'),
        cell: (c) => <span className={styles.club}>{c.getValue() || t('common.none')}</span>,
        meta: { width: 'minmax(110px, 1fr)' },
      }),
      negCol.accessor((r) => r.outcome ?? r.stage, {
        id: 'state',
        header: () => t('market.col.state'),
        cell: (c) => {
          const r = c.row.original;
          const cls = r.outcome === 'signed' ? styles.statusGood : r.outcome ? styles.statusBad : styles.status;
          return <span className={cls}>{r.outcome ? t(`negotiation.outcomeShort.${r.outcome}`) : t(`negotiation.stageShort.${r.stage}`)}</span>;
        },
        meta: { width: '150px' },
      }),
      negCol.accessor((r) => r.lastFee ?? 0, {
        id: 'fee',
        header: () => t('market.col.fee'),
        cell: (c) => <span className="num">{c.row.original.lastFee !== null ? money(c.row.original.lastFee) : t('common.none')}</span>,
        meta: { width: '88px', align: 'end' },
      }),
      negCol.accessor((r) => r.lastWage ?? 0, {
        id: 'wage',
        header: () => t('squad.col.wage'),
        cell: (c) => <span className="num">{c.row.original.lastWage !== null ? money(c.row.original.lastWage) : t('common.none')}</span>,
        meta: { width: '88px', align: 'end' },
      }),
      negCol.accessor('updatedOn', {
        header: () => t('market.col.updated'),
        cell: (c) => <span className="num">{formatDateShort(c.getValue(), t)}</span>,
        meta: { width: '64px', align: 'end' },
      }),
    ],
    [t, i18n.language],
  );
  if (!rows) return null;
  return (
    <Panel>
      {rows.length === 0 ? (
        <EmptyState text={t('market.negotiationsEmpty')} />
      ) : (
        <DataTable
          data={rows}
          columns={columns}
          label={t('market.tabs.negotiations')}
          getRowId={(r) => r.id}
          onRowClick={(r) => openPanel({ kind: 'negotiation', id: r.id })}
          selectedId={panel?.kind === 'negotiation' ? panel.id : null}
          rowClassName={(r) => (r.stage === 'closed' ? styles.meta : undefined)}
        />
      )}
    </Panel>
  );
}

function OffersTab({ money }: { money: (v: Cents) => string }) {
  const { t } = useTranslation();
  const offers = useEngineQuery('offers', {});
  if (!offers) return null;
  if (offers.length === 0) {
    return (
      <Panel>
        <EmptyState text={t('market.offersEmpty')} />
      </Panel>
    );
  }
  return (
    <Panel>
      <ul className={styles.offers}>
        {offers.map((o) => (
          <OfferRow key={o.id} offer={o} money={money} />
        ))}
      </ul>
    </Panel>
  );
}

function OfferRow({ offer: o, money }: { offer: OfferView; money: (v: Cents) => string }) {
  const { t, i18n } = useTranslation();
  const { act } = useGameActions();
  const openPanel = usePanel((s) => s.open);
  const [counter, setCounter] = useState<Cents | null>(null);
  const pending = o.status === 'pending';
  return (
    <li className={styles.offer}>
      <div className={styles.offerMain}>
        <span className={styles.offerTitle}>
          <PositionTag position={o.player.positions[0] ?? 'CM'} />
          <button type="button" className={styles.linkName} onClick={() => openPanel({ kind: 'player', id: o.player.id })}>
            {o.player.name}
          </button>
          <span className={styles.meta}>{t('market.offerValue', { value: money(o.player.value) })}</span>
        </span>
        <span className={styles.meta}>
          {t(o.kind === 'loan' ? 'market.offerLoanFrom' : 'market.offerFrom', { club: o.from.popularName, date: formatDateShort(o.receivedOn, t) })}
        </span>
      </div>
      <div className={styles.offerMain}>
        <span className={styles.offerTitle}>
          <Crest initials={o.from.shortName} color={o.from.primaryColor} secondary={o.from.secondaryColor} size={24} />
          <span className={`${styles.offerFee} num`}>
            {o.kind === 'loan' ? t('market.loanShare', { value: o.bid.wageSharePct }) : money(o.bid.fee)}
          </span>
        </span>
        <span className={pending ? styles.status : o.status === 'accepted' ? styles.statusGood : styles.statusBad}>
          {pending ? t('market.offerExpires', { date: formatDateShort(o.expiresOn, t) }) : t(`market.offerStatus.${o.status}`)}
        </span>
      </div>
      {pending ? (
        <div className={styles.offerActions}>
          {o.kind === 'transfer' && (
            <>
              <Field label={t('market.counterFee')} className={styles.counterField}>
                {(id) => <MoneyInput id={id} value={counter} onChange={setCounter} locale={i18n.language} />}
              </Field>
              <Button disabled={counter === null} onClick={() => counter !== null && void act({ type: 'respondOffer', offerId: o.id, action: 'counter', fee: counter })}>
                {t('market.counter')}
              </Button>
            </>
          )}
          <Button variant="ghost" onClick={() => void act({ type: 'respondOffer', offerId: o.id, action: 'reject' })}>
            {t('market.reject')}
          </Button>
          <Button variant="primary" onClick={() => void act({ type: 'respondOffer', offerId: o.id, action: 'accept' })}>
            {t('market.accept')}
          </Button>
        </div>
      ) : (
        <span />
      )}
    </li>
  );
}

const trCol = columnHelper<TransferView>();

function TransfersTab({ money }: { money: (v: Cents) => string }) {
  const { t, i18n } = useTranslation();
  const [onlyMine, setOnlyMine] = useState(false);
  const summary = useEngineQuery('summary', {});
  const clubId = onlyMine ? summary?.club?.id : undefined;
  const rows = useEngineQuery('transfers', clubId ? { clubId, limit: 200 } : { limit: 200 });
  const openPanel = usePanel((s) => s.open);
  const columns = useMemo<Columns<TransferView>>(
    () => [
      trCol.accessor('date', { header: () => t('market.col.date'), cell: (c) => <span className="num">{formatDateShort(c.getValue(), t)}</span>, meta: { width: '64px' } }),
      trCol.accessor((r) => r.player.name, {
        id: 'player',
        header: () => t('squad.col.name'),
        cell: (c) => <span className={styles.nameText}>{c.getValue()}</span>,
        meta: { width: 'minmax(160px, 1.4fr)' },
        sortFn: 'text',
      }),
      trCol.accessor((r) => r.from?.popularName ?? '', {
        id: 'from',
        header: () => t('market.col.from'),
        cell: (c) => <span className={styles.club}>{c.getValue() || t('player.free')}</span>,
        meta: { width: 'minmax(110px, 1fr)' },
      }),
      trCol.accessor((r) => r.to?.popularName ?? '', {
        id: 'to',
        header: () => t('market.col.to'),
        cell: (c) => <span className={styles.club}>{c.getValue() || t('player.free')}</span>,
        meta: { width: 'minmax(110px, 1fr)' },
      }),
      trCol.accessor('kind', { header: () => t('market.col.kind'), cell: (c) => t(`market.transferKind.${c.getValue()}`), meta: { width: '120px' } }),
      trCol.accessor('fee', {
        header: () => t('market.col.fee'),
        cell: (c) => <span className="num">{c.getValue() > 0 ? money(c.getValue()) : t('common.none')}</span>,
        meta: { width: '88px', align: 'end' },
      }),
    ],
    [t, i18n.language],
  );
  if (!rows) return null;
  return (
    <Panel>
      <div className={styles.resultBar}>
        <span>{t('market.transfersCount', { count: rows.length })}</span>
        <Button variant="ghost" onClick={() => setOnlyMine((v) => !v)}>
          {onlyMine ? t('market.showAllTransfers') : t('market.showMyTransfers')}
        </Button>
      </div>
      {rows.length === 0 ? (
        <EmptyState text={t('market.transfersEmpty')} />
      ) : (
        <DataTable
          data={rows}
          columns={columns}
          label={t('market.tabs.transfers')}
          getRowId={(r) => `${r.date}-${r.player.id}-${r.kind}`}
          onRowClick={(r) => openPanel({ kind: 'player', id: r.player.id })}
          maxHeight={560}
        />
      )}
    </Panel>
  );
}
