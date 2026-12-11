import { useMemo } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import type { Cents, ContractHorizon, ContractRow } from '../../../engine';
import { Button } from '../../components/Button';
import { DataTable, columnHelper, type Columns } from '../../components/DataTable';
import { Meter } from '../../components/Meter';
import { PositionTag } from '../../components/PositionTag';
import { EmptyState, Panel, Screen, ScreenHeader, Section } from '../../components/Screen';
import { Stars } from '../../components/Stars';
import { useEngineQuery } from '../../hooks/useEngineQuery';
import { usePanel } from '../../stores/panel';
import { formatDateMedium, formatDateShort, formatMoney } from '../../format';
import { POSITION_ORDER } from '../market/playerColumns';
import styles from './ContractsScreen.module.css';

const col = columnHelper<ContractRow>();
const HORIZONS: readonly ContractHorizon[] = ['sixMonths', 'oneYear', 'twoYears', 'later'];

/** Contratos do elenco (GDD 5.2): linha do tempo de vencimentos, renovações e listas. */
export function ContractsScreen() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const rows = useEngineQuery('contracts', {});
  const status = useEngineQuery('marketStatus', {});
  const openPanel = usePanel((s) => s.open);
  const panel = usePanel((s) => s.target);
  const money = (v: Cents) => formatMoney(v, t, i18n.language);

  const columns = useMemo<Columns<ContractRow>>(
    () => [
      col.accessor((r) => POSITION_ORDER.indexOf(r.positions[0] ?? 'CM'), {
        id: 'pos',
        header: () => t('squad.col.pos'),
        cell: (c) => <PositionTag position={c.row.original.positions[0] ?? 'CM'} />,
        meta: { width: '44px' },
      }),
      col.accessor('name', {
        header: () => t('squad.col.name'),
        cell: (c) => <span className={styles.name}>{c.getValue()}</span>,
        meta: { width: 'minmax(160px, 1.5fr)' },
        sortFn: 'text',
      }),
      col.accessor('age', { header: () => t('squad.col.age'), cell: (c) => <span className="num">{c.getValue()}</span>, meta: { width: '48px', align: 'end' } }),
      col.accessor('stars', { header: () => t('squad.col.level'), cell: (c) => <Stars value={c.getValue()} />, meta: { width: '72px' } }),
      col.accessor('morale', {
        header: () => t('squad.col.morale'),
        cell: (c) => <Meter value={c.getValue()} label={t('squad.col.morale')} warnBelow={45} badBelow={30} />,
        meta: { width: '88px' },
      }),
      col.accessor('wageWeekly', { header: () => t('squad.col.wage'), cell: (c) => <span className="num">{money(c.getValue())}</span>, meta: { width: '88px', align: 'end' } }),
      col.accessor((r) => r.endDate ?? 0, {
        id: 'end',
        header: () => t('contracts.col.end'),
        cell: (c) => {
          const r = c.row.original;
          return <span className={`num ${styles[r.horizon]}`}>{r.endDate ? formatDateMedium(r.endDate, t) : t('common.none')}</span>;
        },
        meta: { width: '96px', align: 'end' },
      }),
      col.accessor((r) => r.releaseClause ?? 0, {
        id: 'clause',
        header: () => t('contracts.col.clause'),
        cell: (c) => <span className="num">{c.row.original.releaseClause !== null ? money(c.row.original.releaseClause) : t('common.none')}</span>,
        meta: { width: '88px', align: 'end' },
      }),
      col.accessor('value', { header: () => t('squad.col.value'), cell: (c) => <span className="num">{money(c.getValue())}</span>, meta: { width: '88px', align: 'end' } }),
      col.accessor((r) => statusKey(r), {
        id: 'status',
        header: () => t('contracts.col.status'),
        cell: (c) => <StatusText row={c.row.original} />,
        meta: { width: 'minmax(150px, 1.2fr)' },
      }),
    ],
    [t, i18n.language],
  );

  if (rows === undefined || status === undefined) return null;
  if (status === null) {
    return (
      <Screen>
        <ScreenHeader title={t('nav.items.contracts')} />
        <Panel>
          <EmptyState text={t('market.noClub')} action={<Button onClick={() => void navigate({ to: '/game/club-select' })}>{t('squad.noClubAction')}</Button>} />
        </Panel>
      </Screen>
    );
  }

  const counts = Object.fromEntries(HORIZONS.map((h) => [h, rows.filter((r) => r.horizon === h && !r.incoming && r.loan?.direction !== 'in').length]));
  const room = (status.wageBudgetWeekly - status.wageBillWeekly) as Cents;

  return (
    <Screen>
      <ScreenHeader
        title={t('nav.items.contracts')}
        subtitle={t('contracts.subtitle', { bill: money(status.wageBillWeekly), budget: money(status.wageBudgetWeekly), room: money(room) })}
      />
      <Section label={t('contracts.timeline')} aside={t('contracts.timelineHint')}>
        <ol className={styles.timeline}>
          {HORIZONS.map((h) => (
            <li key={h} className={`${styles.bucket} ${styles[`bucket_${h}`]}`}>
              <span className={styles.bucketCount}>{counts[h]}</span>
              <span className={styles.bucketLabel}>{t(`contracts.horizon.${h}`)}</span>
            </li>
          ))}
        </ol>
      </Section>
      <Panel>
        <DataTable
          data={rows}
          columns={columns}
          label={t('contracts.tableLabel')}
          getRowId={(r) => r.id}
          onRowClick={(r) => openPanel({ kind: 'player', id: r.id })}
          selectedId={panel?.kind === 'player' ? panel.id : null}
          initialSorting={[{ id: 'end', desc: false }]}
        />
      </Panel>
    </Screen>
  );
}

function statusKey(r: ContractRow): string {
  if (r.incoming) return 'incoming';
  if (r.loan) return `loan-${r.loan.direction}`;
  if (r.negotiationId) return 'renewing';
  if (r.listing?.transfer) return 'listed';
  if (r.listing?.loan) return 'listedLoan';
  return '';
}

function StatusText({ row: r }: { row: ContractRow }) {
  const { t } = useTranslation();
  if (r.incoming) return <span className={styles.pos}>{t('contracts.status.incoming', { date: formatDateShort(r.incoming, t) })}</span>;
  if (r.loan?.direction === 'out') return <span className={styles.muted}>{t('contracts.status.loanOut', { club: r.loan.club.popularName })}</span>;
  if (r.loan?.direction === 'in') return <span className={styles.muted}>{t('contracts.status.loanIn', { club: r.loan.club.popularName })}</span>;
  if (r.negotiationId) return <span className={styles.accent}>{t('contracts.status.renewing')}</span>;
  if (r.listing?.transfer && r.listing.loan) return <span className={styles.warn}>{t('contracts.status.listedBoth')}</span>;
  if (r.listing?.transfer) return <span className={styles.warn}>{t('contracts.status.listed')}</span>;
  if (r.listing?.loan) return <span className={styles.warn}>{t('contracts.status.listedLoan')}</span>;
  return null;
}
