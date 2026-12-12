import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { CompetitionRef, CompetitionView, FixtureView, StandingView } from '../../../engine';
import { IconButton } from '../../components/Button';
import { Crest } from '../../components/Crest';
import { DataTable, columnHelper, type Columns } from '../../components/DataTable';
import { Field, Select } from '../../components/Field';
import { EmptyState, Panel, Screen, ScreenHeader, Section } from '../../components/Screen';
import { iconProps } from '../../components/icons';
import { useEngineQuery } from '../../hooks/useEngineQuery';
import { usePanel } from '../../stores/panel';
import { useSession } from '../../stores/session';
import { formatDateShort, seasonLabel } from '../../format';
import styles from './MatchesScreen.module.css';

const col = columnHelper<StandingView>();
const num = (v: number) => <span className="num">{v}</span>;

/** Partidas: escolha da competição; liga com classificação e rodadas, copa por fases. */
export function MatchesScreen() {
  const { t } = useTranslation();
  const [compId, setCompId] = useState<string | undefined>(undefined);
  const competitions = useEngineQuery('competitions', {});
  const competition = useEngineQuery('competition', compId ? { competitionId: compId } : {});
  const [round, setRound] = useState<number | null>(null);

  // Abre na rodada atual; segue a rodada atual enquanto o jogador não navegar.
  useEffect(() => {
    if (competition && round === null) setRound(competition.currentRound);
  }, [competition, round]);

  if (!competition || !competitions) return null;
  const shown = Math.min(round ?? competition.currentRound, competition.rounds);
  const season = seasonLabel(competition.season, competition.crossesYear);

  return (
    <Screen>
      <ScreenHeader
        title={t('nav.items.matches')}
        subtitle={
          competition.type === 'cup'
            ? t('matches.subtitleCup', { competition: competition.name, season, count: competition.cupRounds[0] ? competition.cupRounds.length : 0 })
            : t('matches.subtitle', { competition: competition.name, season, round: competition.currentRound, rounds: competition.rounds })
        }
        actions={
          <CompetitionPicker
            items={competitions}
            value={competition.id}
            onChange={(id) => {
              setCompId(id);
              setRound(null);
            }}
          />
        }
      />
      {competition.type === 'cup' ? (
        <CupView competition={competition} round={shown} onRound={setRound} />
      ) : (
        <LeagueView competition={competition} round={shown} onRound={setRound} />
      )}
    </Screen>
  );
}

/** Seletor de competições, agrupado por país. */
function CompetitionPicker({ items, value, onChange }: { items: readonly CompetitionRef[]; value: string; onChange: (id: string) => void }) {
  const { t } = useTranslation();
  if (items.length < 2) return null;
  const groups: { nation: string; items: CompetitionRef[] }[] = [];
  for (const c of items) {
    const key = c.mine ? 'mine' : c.nation;
    const g = groups.find((x) => x.nation === key);
    if (g) g.items.push(c);
    else groups.push({ nation: key, items: [c] });
  }
  return (
    <Field label={t('matches.competitionLabel')} className={styles.picker}>
      {(id) => (
        <Select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
          {groups.map((g) => (
            <optgroup key={g.nation} label={g.nation === 'mine' ? t('matches.myCompetitions') : t(`nation.${g.nation}`)}>
              {g.items.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </optgroup>
          ))}
        </Select>
      )}
    </Field>
  );
}

function RoundNav({ round, total, label, onRound }: { round: number; total: number; label: string; onRound: (r: number) => void }) {
  const { t } = useTranslation();
  return (
    <span className={styles.roundNav}>
      <IconButton variant="ghost" label={t('common.prevRound')} icon={<ChevronLeft {...iconProps} />} disabled={round <= 1} onClick={() => onRound(round - 1)} />
      <span className={`${styles.roundLabel} num`}>{label}</span>
      <IconButton variant="ghost" label={t('common.nextRound')} icon={<ChevronRight {...iconProps} />} disabled={round >= total} onClick={() => onRound(round + 1)} />
    </span>
  );
}

/** Copa: uma fase por vez, com folgas da primeira fase e campeão. */
function CupView({ competition, round, onRound }: { competition: CompetitionView; round: number; onRound: (r: number) => void }) {
  const { t } = useTranslation();
  const clubId = useSession((s) => s.summary?.club?.id ?? null);
  const openPanel = usePanel((s) => s.open);
  const current = competition.cupRounds.find((r) => r.round === round);
  if (!current) return null;
  return (
    <div className={styles.layout}>
      <Section
        id="cup-round"
        label={t(`cup.round.${current.key}`)}
        aside={<RoundNav round={round} total={competition.rounds} label={t('cup.roundOf', { n: round, total: competition.rounds })} onRound={onRound} />}
      >
        <Panel>
          {current.fixtures.length === 0 ? (
            <EmptyState text={t('cup.notDrawn', { date: formatDateShort(current.date, t) })} />
          ) : (
            <ul className={styles.fixtures}>
              {current.fixtures.map((f) => (
                <FixtureRow key={f.id} fixture={f} highlight={f.home.id === clubId || f.away.id === clubId} onOpen={() => openPanel({ kind: 'match', id: f.id })} />
              ))}
            </ul>
          )}
        </Panel>
      </Section>
      <Section id="cup-info" label={t('cup.infoTitle')}>
        <Panel>
          <dl className={styles.cupFacts}>
            <div className={styles.cupFact}>
              <dt>{t('cup.champion')}</dt>
              <dd>{competition.champion ? competition.champion.name : t('cup.undecided')}</dd>
            </div>
            <div className={styles.cupFact}>
              <dt>{t('cup.format')}</dt>
              <dd>{t('cup.formatValue')}</dd>
            </div>
          </dl>
          {round === 1 && competition.byes.length > 0 && (
            <div className={styles.byes}>
              <p className={styles.byesTitle}>{t('cup.byes', { count: competition.byes.length })}</p>
              <ul className={styles.byeList}>
                {competition.byes.map((c) => (
                  <li key={c.id} className={styles.byeItem}>
                    <Crest initials={c.shortName} color={c.primaryColor} secondary={c.secondaryColor} size={18} />
                    <span className={styles.clubName}>{c.popularName}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Panel>
      </Section>
    </div>
  );
}

function LeagueView({ competition, round, onRound }: { competition: CompetitionView; round: number; onRound: (r: number) => void }) {
  const { t } = useTranslation();
  const clubId = useSession((s) => s.summary?.club?.id ?? null);
  const fixtures = useEngineQuery('fixtures', { competitionId: competition.id });
  const openPanel = usePanel((s) => s.open);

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

  if (!fixtures) return null;
  const roundFixtures = fixtures.filter((f) => f.round === round);
  const zones = new Set(competition.standings.map((r) => r.zone).filter(Boolean));

  return (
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
            {zones.has('title') && <span className={styles.legendTitle}>{t('matches.zones.title')}</span>}
            {zones.has('promotion') && <span className={styles.legendPromotion}>{t('matches.zones.promotion')}</span>}
            {zones.has('relegation') && <span className={styles.legendRelegation}>{t('matches.zones.relegation')}</span>}
          </p>
        </Section>

        <Section
          id="fixtures"
          label={t('matches.fixtures')}
          aside={<RoundNav round={round} total={competition.rounds} label={t('common.roundOf', { n: round, total: competition.rounds })} onRound={onRound} />}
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
  const pens = fixture.penalties;
  const body = (
    <>
      <span className={`${styles.date} num`}>{formatDateShort(fixture.date, t)}</span>
      <span className={`${styles.team} ${styles.home}`}>
        <span className={styles.teamName}>{fixture.home.popularName}</span>
        <Crest initials={fixture.home.shortName} color={fixture.home.primaryColor} secondary={fixture.home.secondaryColor} size={20} />
      </span>
      <span className={`${styles.score} num`}>
        {played ? `${fixture.score?.[0]} – ${fixture.score?.[1]}` : t('common.vs')}
        {pens && <span className={styles.pens}>{t('cup.penalties', { home: pens[0], away: pens[1] })}</span>}
      </span>
      <span className={styles.team}>
        <Crest initials={fixture.away.shortName} color={fixture.away.primaryColor} secondary={fixture.away.secondaryColor} size={20} />
        <span className={styles.teamName}>{fixture.away.popularName}</span>
      </span>
    </>
  );
  return (
    <li className={[styles.fixture, highlight && styles.mine].filter(Boolean).join(' ')}>
      {played && fixture.hasReport ? (
        <button type="button" className={styles.fixtureButton} onClick={onOpen} aria-label={t('matches.openReport', { home: fixture.home.name, away: fixture.away.name })}>
          {body}
        </button>
      ) : (
        <div className={styles.fixtureButton}>{body}</div>
      )}
    </li>
  );
}
