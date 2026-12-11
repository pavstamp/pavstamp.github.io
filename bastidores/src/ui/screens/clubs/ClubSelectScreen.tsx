import { useMemo, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import type { ClubOption } from '../../../engine';
import { Button } from '../../components/Button';
import { Crest } from '../../components/Crest';
import { DataTable, columnHelper, type Columns } from '../../components/DataTable';
import { EmptyState, Panel, Screen, ScreenHeader, Section } from '../../components/Screen';
import { Stars } from '../../components/Stars';
import { useEngineQuery } from '../../hooks/useEngineQuery';
import { useGameActions } from '../../hooks/useGameActions';
import { useSession } from '../../stores/session';
import { useToasts } from '../../stores/toasts';
import { formatMoney } from '../../format';
import styles from './ClubSelectScreen.module.css';

const col = columnHelper<ClubOption>();
const DIFFICULTY_ORDER = ['easy', 'normal', 'hard', 'veryHard'];

/** Escolha de clube no início da carreira: tabela à esquerda, ficha à direita. */
export function ClubSelectScreen() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const summary = useSession((s) => s.summary);
  const busy = useSession((s) => s.busy);
  const clubs = useEngineQuery('clubOptions', {});
  const competition = useEngineQuery('competition', {});
  const { takeJob } = useGameActions();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const money = (v: ClubOption['balance']) => formatMoney(v, t, i18n.language);
  const selected = clubs?.find((c) => c.id === selectedId) ?? null;

  const columns = useMemo<Columns<ClubOption>>(
    () => [
      col.accessor('popularName', {
        header: () => t('clubSelect.col.club'),
        cell: (c) => (
          <span className={styles.clubCell}>
            <Crest initials={c.row.original.shortName} color={c.row.original.primaryColor} secondary={c.row.original.secondaryColor} size={22} />
            <span className={styles.clubName}>{c.getValue()}</span>
          </span>
        ),
        meta: { width: 'minmax(190px, 1.6fr)' },
      }),
      col.accessor('reputation', {
        header: () => t('clubSelect.col.expectation'),
        cell: (c) => t(`expectation.${c.row.original.expectation}`),
        meta: { width: 'minmax(132px, 1fr)' },
      }),
      col.accessor('squadLevel', { header: () => t('clubSelect.col.squad'), cell: (c) => <Stars value={c.getValue()} />, meta: { width: '56px' } }),
      col.accessor('transferBudget', { header: () => t('clubSelect.col.budget'), cell: (c) => <span className="num">{money(c.getValue())}</span>, meta: { width: '80px', align: 'end' } }),
      col.accessor('wageBillWeekly', { header: () => t('clubSelect.col.wageBill'), cell: (c) => <span className="num">{money(c.getValue())}</span>, meta: { width: '80px', align: 'end' } }),
      col.accessor((r) => DIFFICULTY_ORDER.indexOf(r.difficulty), {
        id: 'difficulty',
        header: () => t('clubSelect.col.difficulty'),
        cell: (c) => <span className={styles[`diff_${c.row.original.difficulty}`]}>{t(`difficulty.${c.row.original.difficulty}`)}</span>,
        meta: { width: '92px' },
      }),
    ],
    [t, i18n.language],
  );

  async function onTake(club: ClubOption) {
    if (await takeJob(club.id)) {
      useToasts.getState().push(t('clubSelect.taken', { club: club.name }), 'pos');
      await navigate({ to: '/game/$screen', params: { screen: 'home' } });
    }
  }

  if (!summary) return null;

  return (
    <Screen>
      <ScreenHeader
        title={t('clubSelect.title')}
        subtitle={t('clubSelect.subtitle', { competition: competition?.name ?? '', season: summary.season, count: clubs?.length ?? 20 })}
        actions={
          <Button variant="ghost" onClick={() => void navigate({ to: '/game/$screen', params: { screen: 'home' } })}>
            {t('clubSelect.unemployed')}
          </Button>
        }
      />
      <div className={styles.layout}>
        <Panel>
          {clubs && (
            <DataTable
              data={clubs}
              columns={columns}
              label={t('clubSelect.tableLabel')}
              getRowId={(c) => c.id}
              onRowClick={(c) => setSelectedId(c.id)}
              selectedId={selectedId}
            />
          )}
        </Panel>
        <Section id="club-detail" label={t('clubSelect.detail.title')} className={styles.detail}>
          <Panel>
            {selected ? (
              <ClubDetail club={selected} money={money} onTake={() => void onTake(selected)} busy={busy} />
            ) : (
              <EmptyState text={t('clubSelect.pick')} />
            )}
          </Panel>
        </Section>
      </div>
    </Screen>
  );
}

function ClubDetail({ club, money, onTake, busy }: { club: ClubOption; money: (v: ClubOption['balance']) => string; onTake: () => void; busy: boolean }) {
  const { t, i18n } = useTranslation();
  const rows: [string, React.ReactNode][] = [
    [t('clubSelect.detail.expectation'), t(`expectation.${club.expectation}`)],
    [t('clubSelect.detail.squad'), <Stars key="s" value={club.squadLevel} />],
    [t('clubSelect.detail.budget'), money(club.transferBudget)],
    [t('clubSelect.detail.wageBill'), t('common.perWeek', { value: money(club.wageBillWeekly) })],
    [t('clubSelect.detail.wageBudget'), t('common.perWeek', { value: money(club.wageBudgetWeekly) })],
    [t('clubSelect.detail.balance'), money(club.balance)],
    [t('clubSelect.detail.debt'), money(club.debt)],
    [t('clubSelect.detail.model'), t(`clubModel.${club.model}`)],
    [t('clubSelect.detail.stadium'), `${club.stadium} · ${t('clubSelect.detail.capacity', { value: new Intl.NumberFormat(i18n.language).format(club.capacity) })}`],
  ];
  return (
    <div className={styles.card}>
      <div className={styles.cardHead}>
        <Crest initials={club.shortName} color={club.primaryColor} secondary={club.secondaryColor} size={48} />
        <div>
          <p className={`${styles.cardName} display`}>{club.name}</p>
          <p className={styles.cardCity}>{[club.city, club.state].filter(Boolean).join(' · ')}</p>
        </div>
      </div>
      <dl className={styles.facts}>
        {rows.map(([k, v]) => (
          <div key={k} className={styles.fact}>
            <dt>{k}</dt>
            <dd className="num">{v}</dd>
          </div>
        ))}
      </dl>
      <div className={styles.cardFoot}>
        <Button variant="primary" onClick={onTake} disabled={busy}>
          {t('clubSelect.take', { club: club.shortName })}
        </Button>
      </div>
    </div>
  );
}
