import { useMemo } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { Ban, Cross } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toYmd, type SquadRow } from '../../../engine';
import { Button } from '../../components/Button';
import { DataTable, columnHelper, type Columns } from '../../components/DataTable';
import { Meter } from '../../components/Meter';
import { PositionTag } from '../../components/PositionTag';
import { EmptyState, Panel, Screen, ScreenHeader } from '../../components/Screen';
import { Stars } from '../../components/Stars';
import { iconProps } from '../../components/icons';
import { useEngineQuery } from '../../hooks/useEngineQuery';
import { usePanel } from '../../stores/panel';
import { formatDateShort, formatMoney } from '../../format';
import { formatRating } from '../../matchFormat';
import styles from './SquadScreen.module.css';

const col = columnHelper<SquadRow>();
const POSITION_ORDER = ['GK', 'RB', 'CB', 'LB', 'DM', 'CM', 'AM', 'RW', 'LW', 'ST'];

export function SquadScreen() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const squad = useEngineQuery('squad', {});
  const panel = usePanel((s) => s.target);
  const openPanel = usePanel((s) => s.open);
  const money = (v: SquadRow['value']) => formatMoney(v, t, i18n.language);

  const columns = useMemo<Columns<SquadRow>>(
    () => [
      col.accessor((r) => POSITION_ORDER.indexOf(r.positions[0] ?? 'CM'), {
        id: 'pos',
        header: () => t('squad.col.pos'),
        cell: (c) => <PositionTag position={c.row.original.positions[0] ?? 'CM'} />,
        meta: { width: '44px' },
      }),
      col.accessor('name', {
        header: () => t('squad.col.name'),
        cell: (c) => (
          <span className={styles.name}>
            <span className={styles.nameText}>{c.getValue()}</span>
            <span className={styles.nation}>{c.row.original.nationality}</span>
          </span>
        ),
        meta: { width: 'minmax(180px, 1.6fr)' },
        sortFn: 'text',
      }),
      col.accessor((r) => (r.injury ? 2 : r.suspended ? 1 : 0), {
        id: 'status',
        header: () => <span className="visually-hidden">{t('squad.col.status')}</span>,
        cell: (c) => <Status row={c.row.original} />,
        meta: { width: '24px', align: 'center' },
      }),
      col.accessor('age', { header: () => t('squad.col.age'), cell: (c) => <span className="num">{c.getValue()}</span>, meta: { width: '48px', align: 'end' } }),
      col.accessor('ability', { header: () => t('squad.col.level'), cell: (c) => <Stars value={c.row.original.stars} />, meta: { width: '72px' } }),
      col.accessor('condition', { header: () => t('squad.col.condition'), cell: (c) => <Meter value={c.getValue()} label={t('squad.col.condition')} />, meta: { width: '96px' } }),
      col.accessor('morale', {
        header: () => t('squad.col.morale'),
        cell: (c) => <Meter value={c.getValue()} label={t('squad.col.morale')} warnBelow={45} badBelow={30} />,
        meta: { width: '96px' },
      }),
      col.accessor('apps', { header: () => t('squad.col.apps'), cell: (c) => <span className="num">{c.getValue()}</span>, meta: { width: '32px', align: 'end' } }),
      col.accessor('goals', { header: () => t('squad.col.goals'), cell: (c) => <span className="num">{c.getValue()}</span>, meta: { width: '32px', align: 'end' } }),
      col.accessor('assists', { header: () => t('squad.col.assists'), cell: (c) => <span className="num">{c.getValue()}</span>, meta: { width: '32px', align: 'end' } }),
      col.accessor((r) => r.avgRating ?? 0, {
        id: 'rating',
        header: () => t('squad.col.rating'),
        cell: (c) => <span className="num">{c.row.original.avgRating === null ? t('common.none') : formatRating(c.row.original.avgRating, i18n.language)}</span>,
        meta: { width: '48px', align: 'end' },
      }),
      col.accessor('wageWeekly', { header: () => t('squad.col.wage'), cell: (c) => <span className="num">{money(c.getValue())}</span>, meta: { width: '96px', align: 'end' } }),
      col.accessor((r) => r.contractEnd ?? 0, {
        id: 'contract',
        header: () => t('squad.col.contract'),
        cell: (c) => <span className="num">{c.row.original.contractEnd ? toYmd(c.row.original.contractEnd).year : t('common.none')}</span>,
        meta: { width: '64px', align: 'end' },
      }),
      col.accessor('value', { header: () => t('squad.col.value'), cell: (c) => <span className="num">{money(c.getValue())}</span>, meta: { width: '96px', align: 'end' } }),
    ],
    [t, i18n.language],
  );

  if (squad === null) {
    return (
      <Screen>
        <ScreenHeader title={t('nav.items.squad')} />
        <Panel>
          <EmptyState
            text={t('squad.noClubText')}
            action={<Button onClick={() => void navigate({ to: '/game/club-select' })}>{t('squad.noClubAction')}</Button>}
          />
        </Panel>
      </Screen>
    );
  }
  if (!squad) return null;

  return (
    <Screen>
      <ScreenHeader
        title={t('nav.items.squad')}
        subtitle={t('squad.subtitle', { coach: squad.coach?.name ?? t('squad.noCoach'), formation: squad.coach?.formation ?? '', count: squad.rows.length })}
        actions={<span className={`${styles.bill} num`}>{t('squad.wageBill', { value: money(squad.wageBillWeekly) })}</span>}
      />
      <Panel>
        <DataTable
          data={squad.rows}
          columns={columns}
          label={t('squad.tableLabel')}
          getRowId={(r) => r.id}
          onRowClick={(r) => openPanel({ kind: 'player', id: r.id })}
          selectedId={panel?.kind === 'player' ? panel.id : null}
          initialSorting={[{ id: 'pos', desc: false }]}
          rowClassName={(r) => (r.injury || r.suspended ? styles.unavailable : undefined)}
        />
      </Panel>
    </Screen>
  );
}

function Status({ row }: { row: SquadRow }) {
  const { t } = useTranslation();
  if (row.injury) {
    const label = t('squad.injured', { date: formatDateShort(row.injury.until, t) });
    return (
      <span className={styles.injury} title={label} role="img" aria-label={label}>
        <Cross {...iconProps} size={14} />
      </span>
    );
  }
  if (row.suspended) {
    const label = t('squad.suspended', { count: row.suspended });
    return (
      <span className={styles.suspended} title={label} role="img" aria-label={label}>
        <Ban {...iconProps} size={14} />
      </span>
    );
  }
  return null;
}
