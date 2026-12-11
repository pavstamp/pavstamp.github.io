import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { FixtureView, StandingView } from '../../../engine';
import { IconButton } from '../../components/Button';
import { Crest } from '../../components/Crest';
import { DataTable, columnHelper, type Columns } from '../../components/DataTable';
import { Panel, Screen, ScreenHeader, Section } from '../../components/Screen';
import { iconProps } from '../../components/icons';
import { useEngineQuery } from '../../hooks/useEngineQuery';
import { usePanel } from '../../stores/panel';
import { useSession } from '../../stores/session';
import { formatDateShort } from '../../format';
import styles from './MatchesScreen.module.css';

const col = columnHelper<StandingView>();
const num = (v: number) => <span className="num">{v}</span>;

/** Partidas: classificação da liga e rodadas, com súmula no painel lateral. */
export function MatchesScreen() {
  const { t } = useTranslation();
  const clubId = useSession((s) => s.summary?.club?.id ?? null);
  const competition = useEngineQuery('competition', {});
  const fixtures = useEngineQuery('fixtures', {});
  const openPanel = usePanel((s) => s.open);
  const [round, setRound] = useState<number | null>(null);

  // Abre na rodada atual; segue a rodada atual enquanto o jogador não navegar.
  useEffect(() => {
    if (competition && round === null) setRound(competition.currentRound);
  }, [competition, round]);

  const columns = useMemo<Columns<StandingView>>(
    () => [
      col.accessor('position', {
        header: () => t('matches.col.pos'),
        cell: (c) => <span className={`num ${styles.pos}`}>{c.getValue()}</span>,
        meta: { width: '28px', align: 'end' },
      }),
      col.accessor((r) => r.club.popularName, {
        id: 'club',
        header: () => t('matches.col.club'),
        cell: (c) => (
          <span className={styles.club}>
            <Crest initials={c.row.original.club.shortName} color={c.row.original.club.primaryColor} secondary={c.row.original.club.secondaryColor} size={20} />
            <span className={styles.clubName}>{c.getValue()}</span>
          </span>
        ),
        meta: { width: 'minmax(140px, 1fr)' },
        enableSorting: false,
      }),
      col.accessor('points', { header: () => t('matches.col.points'), cell: (c) => <strong className="num">{c.getValue()}</strong>, meta: { width: '32px', align: 'end' } }),
      col.accessor('played', { header: () => t('matches.col.played'), cell: (c) => num(c.getValue()), meta: { width: '28px', align: 'end' } }),
      col.accessor('won', { header: () => t('matches.col.won'), cell: (c) => num(c.getValue()), meta: { width: '28px', align: 'end' } }),
      col.accessor('drawn', { header: () => t('matches.col.drawn'), cell: (c) => num(c.getValue()), meta: { width: '28px', align: 'end' } }),
      col.accessor('lost', { header: () => t('matches.col.lost'), cell: (c) => num(c.getValue()), meta: { width: '28px', align: 'end' } }),
      col.accessor('goalsFor', { header: () => t('matches.col.gf'), cell: (c) => num(c.getValue()), meta: { width: '32px', align: 'end' } }),
      col.accessor('goalsAgainst', { header: () => t('matches.col.ga'), cell: (c) => num(c.getValue()), meta: { width: '32px', align: 'end' } }),
      col.accessor('goalDifference', { header: () => t('matches.col.gd'), cell: (c) => num(c.getValue()), meta: { width: '36px', align: 'end' } }),
      col.accessor((r) => r.form.join(''), {
        id: 'form',
        header: () => t('matches.col.form'),
        cell: (c) => <Form form={c.row.original.form} />,
        meta: { width: '88px' },
        enableSorting: false,
      }),
    ],
    [t],
  );

  if (!competition || !fixtures) return null;
  const shown = round ?? competition.currentRound;
  const roundFixtures = fixtures.filter((f) => f.round === shown);

  return (
    <Screen>
      <ScreenHeader
        title={t('nav.items.matches')}
        subtitle={t('matches.subtitle', { competition: competition.name, season: competition.season, round: competition.currentRound, rounds: competition.rounds })}
      />
      <div className={styles.layout}>
        <Section id="standings" label={t('matches.standings')}>
          <Panel>
            <DataTable
              data={competition.standings}
              columns={columns}
              label={t('matches.tableLabel')}
              getRowId={(r) => r.club.id}
              onRowClick={(r) => openPanel({ kind: 'club', id: r.club.id })}
              selectedId={clubId}
              rowClassName={(r) => (r.zone ? styles[`zone_${r.zone}`] : undefined)}
            />
          </Panel>
          <p className={styles.legend}>
            <span className={styles.legendTitle}>{t('matches.zones.title')}</span>
            <span className={styles.legendRelegation}>{t('matches.zones.relegation')}</span>
          </p>
        </Section>

        <Section
          id="fixtures"
          label={t('matches.fixtures')}
          aside={
            <span className={styles.roundNav}>
              <IconButton variant="ghost" label={t('common.prevRound')} icon={<ChevronLeft {...iconProps} />} disabled={shown <= 1} onClick={() => setRound(shown - 1)} />
              <span className={`${styles.roundLabel} num`}>{t('common.roundOf', { n: shown, total: competition.rounds })}</span>
              <IconButton variant="ghost" label={t('common.nextRound')} icon={<ChevronRight {...iconProps} />} disabled={shown >= competition.rounds} onClick={() => setRound(shown + 1)} />
            </span>
          }
        >
          <Panel>
            <ul className={styles.fixtures}>
              {roundFixtures.map((f) => (
                <FixtureRow key={f.id} fixture={f} highlight={f.home.id === clubId || f.away.id === clubId} onOpen={() => openPanel({ kind: 'match', id: f.id })} />
              ))}
            </ul>
          </Panel>
        </Section>
      </div>
    </Screen>
  );
}

function Form({ form }: { form: readonly ('W' | 'D' | 'L')[] }) {
  const { t } = useTranslation();
  return (
    <span className={styles.form}>
      {form.map((r, i) => (
        <abbr key={i} className={`${styles.formChip} ${styles[`form_${r}`]}`} title={t(`matches.formLabel.${r}`)}>
          {t(`matches.form.${r}`)}
        </abbr>
      ))}
    </span>
  );
}

export function FixtureRow({ fixture, highlight, onOpen }: { fixture: FixtureView; highlight: boolean; onOpen: () => void }) {
  const { t } = useTranslation();
  const played = fixture.score !== null;
  const body = (
    <>
      <span className={`${styles.date} num`}>{formatDateShort(fixture.date, t)}</span>
      <span className={`${styles.team} ${styles.home}`}>
        <span className={styles.teamName}>{fixture.home.popularName}</span>
        <Crest initials={fixture.home.shortName} color={fixture.home.primaryColor} secondary={fixture.home.secondaryColor} size={20} />
      </span>
      <span className={`${styles.score} num`}>{played ? `${fixture.score?.[0]} – ${fixture.score?.[1]}` : t('common.vs')}</span>
      <span className={styles.team}>
        <Crest initials={fixture.away.shortName} color={fixture.away.primaryColor} secondary={fixture.away.secondaryColor} size={20} />
        <span className={styles.teamName}>{fixture.away.popularName}</span>
      </span>
    </>
  );
  return (
    <li className={[styles.fixture, highlight && styles.mine].filter(Boolean).join(' ')}>
      {played ? (
        <button type="button" className={styles.fixtureButton} onClick={onOpen} aria-label={t('matches.openReport', { home: fixture.home.name, away: fixture.away.name })}>
          {body}
        </button>
      ) : (
        <div className={styles.fixtureButton}>{body}</div>
      )}
    </li>
  );
}
