import { useMemo, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import type { ClubOption } from '../../../engine';
import { Button } from '../../components/Button';
import { Crest } from '../../components/Crest';
import { Field, Select, TextInput } from '../../components/Field';
import { Tabs } from '../../components/Tabs';
import { DataTable, columnHelper, type Columns } from '../../components/DataTable';
import { EmptyState, Panel, Screen, ScreenHeader, Section } from '../../components/Screen';
import { Stars } from '../../components/Stars';
import { useEngineQuery } from '../../hooks/useEngineQuery';
import { useGameActions } from '../../hooks/useGameActions';
import { useSession } from '../../stores/session';
import { useToasts } from '../../stores/toasts';
import { formatMoney, seasonLabel } from '../../format';
import styles from './ClubSelectScreen.module.css';

const col = columnHelper<ClubOption>();
const DIFFICULTY_ORDER = ['easy', 'normal', 'hard', 'veryHard'];
/** Ordem dos países no filtro: o da região escolhida vem primeiro. */
const NATION_ORDER = ['BRA', 'ENG', 'ESP', 'ITA', 'GER', 'FRA'];

/** Texto sem acentos e em minúsculas, para a busca. */
const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Escolha de clube no início da carreira: tabela à esquerda, ficha à direita. */
export function ClubSelectScreen() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const summary = useSession((s) => s.summary);
  const busy = useSession((s) => s.busy);
  const clubs = useEngineQuery('clubOptions', {});
  const competitions = useEngineQuery('competitions', {});
  const profile = useEngineQuery('profile', {});
  const { takeJob } = useGameActions();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [nationPick, setNationPick] = useState<string | null>(null);
  const [leaguePick, setLeaguePick] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const money = (v: ClubOption['balance']) => formatMoney(v, t, i18n.language);
  const selected = clubs?.find((c) => c.id === selectedId) ?? null;

  const nations = useMemo(() => {
    const present = new Set((clubs ?? []).map((c) => c.nation));
    const first = summary?.region === 'eur' ? 'ENG' : 'BRA';
    return NATION_ORDER.filter((n) => present.has(n)).sort((a, b) => Number(b === first) - Number(a === first));
  }, [clubs, summary?.region]);
  const nation = nationPick && nations.includes(nationPick) ? nationPick : (nations[0] ?? 'BRA');
  const leagues = (competitions ?? []).filter((c) => c.type === 'league' && c.nation === nation).sort((a, b) => a.tier - b.tier);
  const league = leagues.find((l) => l.id === leaguePick) ?? leagues[0];
  const query = fold(search.trim());
  // A busca procura em todas as ligas; sem busca, a liga escolhida.
  const visible = (clubs ?? []).filter((c) =>
    query ? fold(`${c.name} ${c.popularName} ${c.city}`).includes(query) : c.leagueId === (league?.id ?? c.leagueId),
  );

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
        meta: { width: 'minmax(150px, 1.4fr)' },
      }),
      col.accessor('reputation', {
        header: () => t('clubSelect.col.expectation'),
        cell: (c) => t(`expectation.${c.row.original.expectation}`),
        meta: { width: 'minmax(108px, 1fr)' },
      }),
      col.accessor('squadLevel', { header: () => t('clubSelect.col.squad'), cell: (c) => <Stars value={c.getValue()} />, meta: { width: '56px' } }),
      col.accessor('transferBudget', { header: () => t('clubSelect.col.budget'), cell: (c) => <span className="num">{money(c.getValue())}</span>, meta: { width: '80px', align: 'end' } }),
      col.accessor('wageBillWeekly', { header: () => t('clubSelect.col.wageBill'), cell: (c) => <span className="num">{money(c.getValue())}</span>, meta: { width: '80px', align: 'end' } }),
      col.accessor((r) => Number(r.available), {
        id: 'access',
        header: () => t('clubSelect.col.access'),
        cell: (c) =>
          c.row.original.available ? (
            <span className={styles.diff_easy}>{t('clubSelect.reachable')}</span>
          ) : (
            <span className={styles.locked}>{t('clubSelect.outOfReach')}</span>
          ),
        meta: { width: '104px' },
      }),
      col.accessor((r) => DIFFICULTY_ORDER.indexOf(r.difficulty), {
        id: 'difficulty',
        header: () => t('clubSelect.col.difficulty'),
        cell: (c) => <span className={styles[`diff_${c.row.original.difficulty}`]}>{t(`difficulty.${c.row.original.difficulty}`)}</span>,
        meta: { width: '84px' },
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
        subtitle={
          !summary.director.firstJob
            ? t('clubSelect.notFirstJob')
            : profile && !profile.ignoreReputation
              ? t('clubSelect.reachSubtitle', { rep: profile.reputation, reach: profile.reachRep })
              : profile?.ignoreReputation
                ? t('clubSelect.reachAll')
                : t('clubSelect.subtitle', { count: clubs?.length ?? 0 })
        }
        actions={
          <Button
            variant="ghost"
            title={t('clubSelect.unemployedHint')}
            onClick={() => void navigate({ to: '/game/$screen', params: { screen: summary.director.firstJob ? 'home' : 'profile' } })}
          >
            {t('clubSelect.unemployed')}
          </Button>
        }
      />
      <div className={styles.layout}>
        <Panel>
          <div className={styles.filters}>
            {nations.length > 1 && (
              <Tabs
                items={nations.map((n) => ({ id: n, label: t(`nation.${n}`) }))}
                value={nation}
                onChange={(n) => {
                  setNationPick(n);
                  setLeaguePick(null);
                  setSearch('');
                }}
                label={t('clubSelect.nationLabel')}
              />
            )}
            <div className={styles.filterRow}>
              {leagues.length > 0 && (
                <Field label={t('clubSelect.leagueLabel')} className={styles.leagueField}>
                  {(id) => (
                    <Select id={id} value={league?.id ?? ''} onChange={(e) => setLeaguePick(e.target.value)} disabled={query !== ''}>
                      {leagues.map((l) => (
                        <option key={l.id} value={l.id}>
                          {t('clubSelect.leagueOption', { league: l.name, season: seasonLabel(l.season, l.crossesYear) })}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
              )}
              <Field label={t('clubSelect.searchLabel')} hint={t('clubSelect.searchHint')} className={styles.searchField}>
                {(id) => <TextInput id={id} type="search" value={search} onChange={(e) => setSearch(e.target.value)} autoComplete="off" />}
              </Field>
            </div>
          </div>
          {clubs && (
            <DataTable
              data={visible}
              empty={<EmptyState text={t('clubSelect.noResults', { query: search.trim() })} />}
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
              <ClubDetail club={selected} money={money} onTake={() => void onTake(selected)} busy={busy || !summary.director.firstJob} />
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
          <p className={styles.cardCity}>{[club.city, club.state, club.leagueName].filter(Boolean).join(' · ')}</p>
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
        {!club.available && <p className={styles.lockNote}>{t('clubSelect.outOfReachHint')}</p>}
        <Button variant="primary" onClick={onTake} disabled={busy || !club.available}>
          {t('clubSelect.take', { club: club.shortName })}
        </Button>
      </div>
    </div>
  );
}
