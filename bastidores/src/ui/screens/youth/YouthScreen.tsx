import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { YouthRow } from '../../../engine';
import { Button } from '../../components/Button';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { PositionTag } from '../../components/PositionTag';
import { EmptyState, Panel, Screen, ScreenHeader, Section } from '../../components/Screen';
import { Stars } from '../../components/Stars';
import { useEngineQuery } from '../../hooks/useEngineQuery';
import { useGameActions } from '../../hooks/useGameActions';
import { formatDateShort } from '../../format';
import { usePanel } from '../../stores/panel';
import { useSession } from '../../stores/session';
import { NoClub, Pips, Stat } from '../life/parts';
import styles from '../life/life.module.css';

/** Categorias de base (GDD 7.5): gerações, jovens em destaque e promoções. */
export function YouthScreen() {
  const { t } = useTranslation();
  const academy = useEngineQuery('academy', {});
  const { act } = useGameActions();
  const open = usePanel((s) => s.open);
  const busy = useSession((s) => s.busy);
  const [releasing, setReleasing] = useState<YouthRow | null>(null);
  if (academy === undefined) return null;
  if (academy === null) return <NoClub title={t('nav.items.youth')} subtitle={t('youth.subtitle')} />;
  const full = academy.squadSize >= academy.maxSquad;
  const last = academy.showcase.last;

  return (
    <Screen>
      <ScreenHeader title={t('nav.items.youth')} subtitle={t('youth.subtitle')} />
      <div className={styles.stats}>
        <Stat label={t('youth.level')} value={<Pips value={academy.level} label={t('facilities.levelOf', { value: academy.level })} />} hint={t('youth.levelHint')} />
        <Stat label={t('youth.nextIntake')} value={formatDateShort(academy.nextIntake, t)} hint={t('youth.count', { count: academy.youths.length })} />
        {academy.showcase.date !== null && (
          <Stat
            label={t('youth.showcase')}
            value={last ? t(`youth.stages.${last.stage}`) : formatDateShort(academy.showcase.date, t)}
            hint={last ? t('youth.showcaseSeason', { season: last.season }) : t('youth.showcaseNext')}
          />
        )}
        <Stat label={t('youth.squad')} value={t('youth.squadValue', { n: academy.squadSize, max: academy.maxSquad })} hint={full ? t('youth.squadFull') : t('youth.proAge', { age: academy.proAge })} />
      </div>

      <Section id="youth-list" label={t('youth.players')} aside={t('youth.sorted')}>
        <Panel>
          {academy.youths.length === 0 && <EmptyState text={t('youth.empty')} />}
          {academy.youths.length > 0 && (
            <div className={`${styles.youthRow} ${styles.youthHead}`} aria-hidden="true">
              <span>{t('youth.cols.name')}</span>
              <span>{t('youth.cols.age')}</span>
              <span>{t('youth.cols.position')}</span>
              <span>{t('youth.cols.now')}</span>
              <span>{t('youth.cols.potential')}</span>
              <span />
            </div>
          )}
          {academy.youths.map((y) => (
            <div key={y.id} className={styles.youthRow}>
              <div className={styles.rowMain}>
                <span className={styles.rowTitle}>{y.name}</span>
                <span className={styles.meta}>
                  <span>{y.nationality}</span>
                  <span>{t('youth.generation', { season: y.intake })}</span>
                  <span>{t('youth.professionalism', { value: y.professionalism })}</span>
                  {y.highlight && <span className={styles.pos}>{t('youth.highlight')}</span>}
                  {y.watchedBy && <span className={styles.warn}>{t('youth.watched', { club: y.watchedBy.popularName })}</span>}
                </span>
              </div>
              <span className={`num ${styles.hideNarrow}`}>{y.age}</span>
              <span className={styles.hideNarrow}>
                <PositionTag position={y.position} />
              </span>
              <span className={styles.hideNarrow}>
                <Stars value={y.stars} />
              </span>
              <span className={styles.hideNarrow}>
                <Stars value={y.potentialStars} muted />
              </span>
              <div className={styles.actions}>
                <Button
                  variant="primary"
                  disabled={busy || !y.canPromote || full}
                  title={!y.canPromote ? t('youth.tooYoung', { age: academy.proAge }) : full ? t('youth.squadFull') : undefined}
                  onClick={async () => {
                    const r = await act({ type: 'promoteYouth', youthId: y.id });
                    if (r?.ok) open({ kind: 'player', id: y.id });
                  }}
                >
                  {t('youth.promote')}
                </Button>
                <Button variant="ghost" disabled={busy} onClick={() => setReleasing(y)}>
                  {t('youth.release')}
                </Button>
              </div>
            </div>
          ))}
        </Panel>
      </Section>

      <div className={styles.columns}>
        <Section id="youth-promoted" label={t('youth.promotedTitle')}>
          <Panel>
            {academy.promoted.length === 0 && <EmptyState text={t('youth.promotedEmpty')} />}
            {academy.promoted.map((p) => (
              <div key={p.playerId} className={styles.row}>
                <div className={styles.rowMain}>
                  <span className={styles.rowTitle}>{p.name}</span>
                  <span className={styles.meta}>
                    <span>{formatDateShort(p.date, t)}</span>
                    <span>{t('youth.apps', { count: p.apps })}</span>
                  </span>
                </div>
                <Button variant="ghost" onClick={() => open({ kind: 'player', id: p.playerId })}>
                  {t('youth.openPlayer', { name: p.name })}
                </Button>
              </div>
            ))}
          </Panel>
        </Section>
        <Section id="youth-lost" label={t('youth.lostTitle')}>
          <Panel>
            {academy.lost.length === 0 && <EmptyState text={t('youth.lostEmpty')} />}
            {academy.lost.map((l) => (
              <div key={`${l.name}-${l.date}`} className={styles.row}>
                <div className={styles.rowMain}>
                  <span className={styles.rowTitle}>{l.name}</span>
                  <span className={styles.meta}>
                    <span>{l.club.popularName}</span>
                    <span>{formatDateShort(l.date, t)}</span>
                  </span>
                </div>
              </div>
            ))}
          </Panel>
        </Section>
      </div>

      <ConfirmDialog
        open={releasing !== null}
        title={releasing ? t('youth.releaseTitle', { name: releasing.name }) : ''}
        body={t('youth.releaseBody')}
        confirmLabel={releasing ? t('youth.releaseConfirm', { name: releasing.name }) : ''}
        cancelLabel={t('youth.keep')}
        onCancel={() => setReleasing(null)}
        onConfirm={() => {
          const target = releasing;
          setReleasing(null);
          if (target) void act({ type: 'releaseYouth', youthId: target.id });
        }}
      />
    </Screen>
  );
}
