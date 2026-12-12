import { useTranslation } from 'react-i18next';
import type { AttributeKey, PlayerView } from '../../engine';
import { PlayerMarketActions } from './PlayerMarketActions';
import { Crest } from '../components/Crest';
import { Meter } from '../components/Meter';
import { PositionTag } from '../components/PositionTag';
import { Stars } from '../components/Stars';
import { useEngineQuery } from '../hooks/useEngineQuery';
import { usePanel } from '../stores/panel';
import { formatDateMedium, formatDateShort, formatMoney } from '../format';
import { formatRating } from '../matchFormat';
import styles from './Panel.module.css';

const GROUPS: readonly (readonly [string, readonly AttributeKey[]])[] = [
  ['technical', ['finishing', 'passing', 'dribbling', 'crossing', 'tackling', 'heading']],
  ['mental', ['vision', 'positioning', 'composure', 'workRate']],
  ['physical', ['pace', 'stamina', 'strength']],
  ['goalkeeping', ['handling', 'reflexes']],
];

export function PlayerPanel({ id }: { id: string }) {
  const { t, i18n } = useTranslation();
  const p = useEngineQuery('player', { playerId: id });
  const open = usePanel((s) => s.open);
  if (!p) return null;
  const money = (v: PlayerView['value']) => formatMoney(v, t, i18n.language);
  const s = p.stats;
  const groups = p.positions[0] === 'GK' ? GROUPS : GROUPS.filter(([g]) => g !== 'goalkeeping');

  return (
    <>
      <div className={styles.hero}>
        {p.club && <Crest initials={p.club.shortName} color={p.club.primaryColor} secondary={p.club.secondaryColor} size={40} />}
        <div className={styles.heroText}>
          <p className={`${styles.heroName} display`}>{p.name}</p>
          <p className={styles.heroMeta}>
            {p.positions.map((pos) => (
              <PositionTag key={pos} position={pos} />
            ))}
            <span>{t('player.age', { age: p.age })}</span>
            <span>{p.nationality}</span>
            {p.club ? <span>{p.club.popularName}</span> : <span>{t('player.free')}</span>}
            {p.loan && <span>{t('player.onLoanFrom', { club: p.loan.parent.popularName })}</span>}
          </p>
        </div>
      </div>

      <div className={styles.block}>
        <dl className={styles.kv}>
          <div>
            <dt>{t('player.level')}</dt>
            <dd>
              <Stars value={p.stars[0]} max={p.stars[1]} />
            </dd>
          </div>
          <div>
            <dt>{t('player.potential')}</dt>
            <dd>
              <Stars value={p.potentialStars[0]} max={p.potentialStars[1]} muted />
            </dd>
          </div>
          <div>
            <dt>{t('player.value')}</dt>
            <dd className="num">{money(p.value)}</dd>
          </div>
          <div>
            <dt>{t('player.condition')}</dt>
            <dd>
              <Meter value={p.condition} label={t('player.condition')} />
            </dd>
          </div>
          <div>
            <dt>{t('player.morale')}</dt>
            <dd>
              <Meter value={p.morale} label={t('player.morale')} warnBelow={45} badBelow={30} />
            </dd>
          </div>
          <div>
            <dt>{t('player.foot')}</dt>
            <dd>{t(`foot.${p.foot}`)}</dd>
          </div>
          <div>
            <dt>{t('player.agent')}</dt>
            <dd>
              {p.agent ? (
                <button type="button" className={styles.linkButton} onClick={() => open({ kind: 'agent', id: p.agent!.id })}>
                  {p.agent.name}
                </button>
              ) : (
                t('player.agentNone')
              )}
            </dd>
          </div>
          <div>
            <dt>{t('player.status')}</dt>
            <dd className={p.injury ? styles.negText : p.suspended ? styles.warnText : undefined}>
              {p.injury
                ? `${t(`injuries.${p.injury.kind}`)} · ${formatDateShort(p.injury.until, t)}`
                : p.suspended
                  ? t('squad.suspended', { count: p.suspended })
                  : t('player.fit')}
            </dd>
          </div>
        </dl>
      </div>

      <PlayerMarketActions player={p} />

      <div className={styles.block}>
        <h3 className={styles.blockTitle}>{t('player.season')}</h3>
        <dl className={styles.stats}>
          {(
            [
              ['apps', s.apps],
              ['goals', s.goals],
              ['assists', s.assists],
              ['avgRating', s.apps ? formatRating(Math.round(s.ratingSum / s.apps), i18n.language) : t('common.none')],
              ['minutes', s.minutes],
              ['starts', s.starts],
              ['yellows', s.yellows],
              ['reds', s.reds],
            ] as const
          ).map(([k, v]) => (
            <div key={k} className={styles.stat}>
              <dt>{t(`player.${k}`)}</dt>
              <dd className="num">{v}</dd>
            </div>
          ))}
        </dl>
      </div>

      <div className={styles.block}>
        {p.knowledge < 100 && (
          <p className={styles.muted}>{p.knowledge === 0 ? t('player.unknown') : t('player.partlyKnown', { value: p.knowledge })}</p>
        )}
        {p.grade && <p className={styles.grade}>{t('player.grade', { grade: p.grade })}</p>}
        <div className={styles.attrGroups}>
          {groups.map(([group, keys]) => (
            <div key={group} className={styles.attrGroup}>
              <h3 className={styles.attrGroupTitle}>{t(`attributes.groups.${group}`)}</h3>
              {keys.map((k) => {
                const [lo, hi] = p.attributes[k];
                const exact = lo === hi;
                return (
                  <div
                    key={k}
                    className={[styles.attr, !exact && styles.attrRange, exact && lo >= 15 && styles.attrHigh, exact && lo <= 7 && styles.attrLow].filter(Boolean).join(' ')}
                  >
                    <span>{t(`attributes.${k}`)}</span>
                    <span className={styles.attrBar} aria-hidden="true">
                      <span style={{ width: `${(lo / 20) * 100}%` }} />
                      {!exact && <span className={styles.attrSpan} style={{ left: `${(lo / 20) * 100}%`, width: `${((hi - lo) / 20) * 100}%` }} />}
                    </span>
                    <span className={`${styles.attrValue} num`}>{exact ? lo : t('common.range', { lo, hi })}</span>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      <div className={styles.block}>
        <h3 className={styles.blockTitle}>{t('player.contract')}</h3>
        {p.contract ? (
          <dl className={styles.kv}>
            <div>
              <dt>{t('player.wage')}</dt>
              <dd className="num">{t('common.perWeek', { value: money(p.contract.wageWeekly) })}</dd>
            </div>
            <div>
              <dt>{t('player.contract')}</dt>
              <dd className="num">{t('player.until', { date: formatDateMedium(p.contract.endDate, t) })}</dd>
            </div>
            {p.contract.releaseClause !== null && (
              <div>
                <dt>{t('player.clause')}</dt>
                <dd className="num">{money(p.contract.releaseClause)}</dd>
              </div>
            )}
          </dl>
        ) : (
          <p className={styles.muted}>{t('player.noContract')}</p>
        )}
      </div>

      <div className={styles.block}>
        <h3 className={styles.blockTitle}>{t('player.recent')}</h3>
        {p.recent.length === 0 ? (
          <p className={styles.muted}>{t('player.noRecent')}</p>
        ) : (
          <ul className={styles.list}>
            {p.recent.map((r) => (
              <li key={r.fixtureId} className={styles.listRow}>
                <span className={`${styles.muted} num`}>{formatDateShort(r.date, t)}</span>
                <button type="button" className={styles.linkButton} onClick={() => open({ kind: 'match', id: r.fixtureId })}>
                  {r.opponent.popularName}
                </button>
                <span className={`${styles.muted} num`}>{t('match.minute', { m: r.minutes })}</span>
                <span className="num">{formatRating(r.rating, i18n.language)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
