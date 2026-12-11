import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { Cents, MarketPlayerRow } from '../../../engine';
import { DataTable, columnHelper, type Columns } from '../../components/DataTable';
import { PositionTag } from '../../components/PositionTag';
import { EmptyState, Panel, Screen, ScreenHeader, Section } from '../../components/Screen';
import { useEngineQuery } from '../../hooks/useEngineQuery';
import { usePanel } from '../../stores/panel';
import { formatDateShort, formatMoney } from '../../format';
import { playerColumns } from '../market/playerColumns';
import styles from './ScoutingScreen.module.css';

type ReportRow = MarketPlayerRow;
const col = columnHelper<ReportRow>();
const GRADE_ORDER = ['A', 'B', 'C', 'D', 'E'];

/** Olheiros (GDD 5.6): missões em andamento e relatórios com nota A a E. */
export function ScoutingScreen() {
  const { t, i18n } = useTranslation();
  const view = useEngineQuery('scouting', {});
  const openPanel = usePanel((s) => s.open);
  const panel = usePanel((s) => s.target);
  const money = (v: Cents) => formatMoney(v, t, i18n.language);
  const columns = useMemo<Columns<ReportRow>>(
    () => [
      col.accessor((r) => GRADE_ORDER.indexOf(r.grade ?? 'E'), {
        id: 'grade',
        header: () => t('scouting.col.grade'),
        cell: (c) => <span className={`${styles.grade} ${styles[`grade${c.row.original.grade ?? 'E'}`]}`}>{c.row.original.grade ?? t('common.none')}</span>,
        meta: { width: '56px', align: 'center' },
      }),
      ...playerColumns(t, money),
    ],
    [t, i18n.language],
  );
  if (!view) return null;

  return (
    <Screen>
      <ScreenHeader
        title={t('nav.items.scouting')}
        subtitle={t('scouting.subtitle', { cost: money(view.missionCost), days: view.missionDays, max: view.maxMissions })}
      />
      <Section label={t('scouting.missions')} aside={t('scouting.missionsCount', { count: view.missions.length, max: view.maxMissions })}>
        <Panel>
          {view.missions.length === 0 ? (
            <EmptyState text={t('scouting.missionsEmpty')} />
          ) : (
            <ul className={styles.missions}>
              {view.missions.map((m) => (
                <li key={m.player.id} className={styles.mission}>
                  <PositionTag position={m.player.positions[0] ?? 'CM'} />
                  <button type="button" className={styles.link} onClick={() => openPanel({ kind: 'player', id: m.player.id })}>
                    {m.player.name}
                  </button>
                  <span className={styles.muted}>{m.club?.popularName ?? t('player.free')}</span>
                  <span className={`${styles.muted} num`}>{t('scouting.returns', { date: formatDateShort(m.until, t) })}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </Section>
      <Section label={t('scouting.reports')} aside={t('scouting.gradeHint')}>
        <Panel>
          {view.reports.length === 0 ? (
            <EmptyState text={t('scouting.reportsEmpty')} />
          ) : (
            <DataTable
              data={view.reports}
              columns={columns}
              label={t('scouting.reports')}
              getRowId={(r) => r.id}
              onRowClick={(r) => openPanel({ kind: 'player', id: r.id })}
              selectedId={panel?.kind === 'player' ? panel.id : null}
              initialSorting={[{ id: 'grade', desc: false }]}
            />
          )}
        </Panel>
      </Section>
    </Screen>
  );
}
