import type { ReactNode } from 'react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import type { MatchView, Side } from '../../engine';
import { Crest } from '../components/Crest';
import { PositionTag } from '../components/PositionTag';
import { useEngineQuery } from '../hooks/useEngineQuery';
import { usePanel } from '../stores/panel';
import { formatDateMedium, formatMoney } from '../format';
import { formatRating, formatXg } from '../matchFormat';
import styles from './MatchPanel.module.css';
import base from './Panel.module.css';

type Kind = 'goal' | 'yellow' | 'red' | 'sub' | 'injury';
interface Line {
  readonly minute: number;
  readonly side: Side;
  readonly kind: Kind;
  readonly main: string;
  readonly extra?: string;
}

function timeline(m: MatchView, t: TFunction): Line[] {
  const name = (id: string | null) => (id ? (m.people[id]?.name ?? id) : '');
  const r = m.report;
  const lines: Line[] = [
    ...r.goals.map((g) => {
      const extra = g.penalty ? t('match.penalty') : g.assistId ? t('match.assist', { name: name(g.assistId) }) : undefined;
      return { minute: g.minute, side: g.side, kind: 'goal' as const, main: name(g.scorerId), ...(extra ? { extra } : {}) };
    }),
    ...r.cards.map((c) => ({ minute: c.minute, side: c.side, kind: (c.red ? 'red' : 'yellow') as Kind, main: name(c.playerId) })),
    ...r.subs.map((s) => ({ minute: s.minute, side: s.side, kind: 'sub' as const, main: name(s.onId), extra: name(s.offId) })),
    ...r.injuries.map((i) => ({ minute: i.minute, side: i.side, kind: 'injury' as const, main: name(i.playerId), extra: t('match.injuryDays', { count: i.days }) })),
  ];
  const order: Record<Kind, number> = { goal: 0, red: 1, yellow: 2, injury: 3, sub: 4 };
  return lines.sort((a, b) => a.minute - b.minute || order[a.kind] - order[b.kind]);
}

export function MatchPanel({ id }: { id: string }) {
  const { t, i18n } = useTranslation();
  const m = useEngineQuery('match', { fixtureId: id });
  const open = usePanel((s) => s.open);
  if (!m) return null;
  const { fixture, report } = m;
  const [hg, ag] = fixture.score ?? [0, 0];
  const lines = timeline(m, t);
  const nf = new Intl.NumberFormat(i18n.language);
  const motm = m.people[report.motmId];


  return (
    <>
      <div className={styles.score}>
        <button type="button" className={styles.side} onClick={() => open({ kind: 'club', id: fixture.home.id })}>
          <Crest initials={fixture.home.shortName} color={fixture.home.primaryColor} secondary={fixture.home.secondaryColor} size={44} />
          <span className={styles.sideName}>{fixture.home.popularName}</span>
        </button>
        <div className={styles.result}>
          <span className={`${styles.goals} display num`}>{`${hg} – ${ag}`}</span>
          <span className={styles.ft}>{t('match.fullTime')}</span>
        </div>
        <button type="button" className={styles.side} onClick={() => open({ kind: 'club', id: fixture.away.id })}>
          <Crest initials={fixture.away.shortName} color={fixture.away.primaryColor} secondary={fixture.away.secondaryColor} size={44} />
          <span className={styles.sideName}>{fixture.away.popularName}</span>
        </button>
      </div>
      <p className={styles.meta}>
        <span>{t('match.meta', { competition: m.competitionShort, round: fixture.round, date: formatDateMedium(fixture.date, t) })}</span>
        <span>
          {m.stadium} · {t('match.attendance', { value: nf.format(report.attendance) })} · {t('match.gate', { value: formatMoney(report.gate, t, i18n.language) })}
        </span>
      </p>

      <section className={base.block} aria-labelledby="match-events">
        <h3 id="match-events" className={base.blockTitle}>
          {t('match.events')}
        </h3>
        {lines.length === 0 ? (
          <p className={base.muted}>{t('match.noEvents')}</p>
        ) : (
          <ol className={styles.events}>
            {lines.map((l, i) => (
              <li key={i} className={`${styles.event} ${l.side === 'home' ? styles.evHome : styles.evAway}`}>
                <span className={`${styles.minute} num`}>{t('match.minute', { m: l.minute })}</span>
                <span className={styles.evBody}>
                  <EventMark kind={l.kind} label={t(`match.event.${l.kind}`)} />
                  <span className={l.kind === 'goal' ? styles.evGoal : undefined}>{l.main}</span>
                  {l.extra && <span className={styles.evExtra}>{l.kind === 'sub' ? `↔ ${l.extra}` : l.extra}</span>}
                </span>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section className={base.block} aria-labelledby="match-stats">
        <h3 id="match-stats" className={base.blockTitle}>
          {t('match.stats')}
        </h3>
        <StatRow label={t('match.statPossession')} home={report.stats.possession[0]} away={report.stats.possession[1]} format={(v) => `${v}%`} />
        <StatRow label={t('match.statShots')} home={report.stats.shots[0]} away={report.stats.shots[1]} />
        <StatRow label={t('match.statOnTarget')} home={report.stats.onTarget[0]} away={report.stats.onTarget[1]} />
        <StatRow label={t('match.statXg')} home={report.stats.xg[0]} away={report.stats.xg[1]} format={(v) => formatXg(v, i18n.language)} />
      </section>

      <section className={base.block} aria-labelledby="match-lineups">
        <h3 id="match-lineups" className={base.blockTitle}>
          {t('match.lineups')}
        </h3>
        {motm && (
          <p className={styles.motm}>
            <span className={base.muted}>{t('match.motm')}</span>
            <button type="button" className={base.linkButton} onClick={() => open({ kind: 'player', id: motm.id })}>
              {motm.name}
            </button>
          </p>
        )}
        <div className={styles.lineups}>
          {(['home', 'away'] as const).map((side) => (
            <div key={side}>
              <p className={styles.formation}>
                {(side === 'home' ? fixture.home : fixture.away).shortName} · {report.formations[side === 'home' ? 0 : 1]}
              </p>
              <ol className={styles.lineup}>
                {report.lineups[side].map((l, i) => (
                  <li key={l.playerId} className={[styles.player, i === 11 && styles.firstSub].filter(Boolean).join(' ')}>
                    <PositionTag position={l.slot} />
                    <button type="button" className={`${base.linkButton} ${styles.playerName}`} onClick={() => open({ kind: 'player', id: l.playerId })}>
                      {m.people[l.playerId]?.name ?? l.playerId}
                    </button>
                    <span className={`${styles.rating} ${l.rating >= 75 ? styles.ratingHigh : l.rating < 60 ? styles.ratingLow : ''} num`}>
                      {formatRating(l.rating, i18n.language)}
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}

function EventMark({ kind, label }: { kind: Kind; label: string }): ReactNode {
  return <span className={`${styles.mark} ${styles[`mark_${kind}`]}`} role="img" aria-label={label} title={label} />;
}

function StatRow({ label, home, away, format = String }: { label: string; home: number; away: number; format?: (v: number) => string }) {
  const total = home + away;
  const share = total > 0 ? (home / total) * 100 : 50;
  return (
    <div className={styles.stat}>
      <div className={styles.statHead}>
        <span className="num">{format(home)}</span>
        <span className={styles.statLabel}>{label}</span>
        <span className="num">{format(away)}</span>
      </div>
      <div className={styles.statBar} aria-hidden="true">
        <span className={styles.statHome} style={{ width: `${share}%` }} />
      </div>
    </div>
  );
}
