import { useTranslation } from 'react-i18next';
import { Button } from '../../components/Button';
import { Meter } from '../../components/Meter';
import { EmptyState, Panel, Screen, ScreenHeader, Section } from '../../components/Screen';
import { useEngineQuery } from '../../hooks/useEngineQuery';
import { formatDateShort } from '../../format';
import { usePanel } from '../../stores/panel';
import { NoClub, Stat } from '../life/parts';
import styles from '../life/life.module.css';

/** Torcida (GDD 7.2): perfis, humor, expectativas e rivais. */
export function FansScreen() {
  const { t, i18n } = useTranslation();
  const fans = useEngineQuery('fans', {});
  const open = usePanel((s) => s.open);
  if (fans === undefined) return null;
  if (fans === null) return <NoClub title={t('nav.items.fans')} subtitle={t('fans.subtitle')} />;
  const n = (v: number) => v.toLocaleString(i18n.language);

  return (
    <Screen>
      <ScreenHeader title={t('nav.items.fans')} subtitle={t('fans.subtitle')} />
      <div className={styles.stats}>
        <Stat label={t('fans.mood')} value={t(`relations.words.fans.${fans.band}`)} hint={<Meter value={fans.mood} label={t('fans.mood')} warnBelow={40} badBelow={25} />} />
        <Stat label={t('fans.fanBase')} value={t('fans.thousands', { value: n(fans.fanBaseThousands) })} hint={t('fans.members', { value: n(fans.members) })} />
        <Stat
          label={t('fans.attendance')}
          value={fans.averageAttendance !== null ? n(fans.averageAttendance) : t('common.none')}
          hint={t('fans.capacity', { value: n(fans.capacity) })}
        />
      </div>

      {fans.protestRisk && <p className={styles.note}>{fans.lastProtest ? t('fans.protested', { date: formatDateShort(fans.lastProtest, t) }) : t('fans.protestRisk')}</p>}

      <div className={styles.columns}>
        <div className={styles.stack}>
          <Section id="fans-expectations" label={t('fans.expectationsTitle')}>
            <Panel>
              {fans.expectations.length === 0 && <EmptyState text={t('fans.expectationsEmpty')} />}
              {fans.expectations.map((e) => (
                <div key={e.kind} className={styles.row}>
                  <div className={styles.rowMain}>
                    <span className={styles.rowTitle}>{t(`fans.expectationsLong.${e.kind}`, { subject: e.subject ?? '' })}</span>
                    <span className={styles.meta}>{t(`fans.expectationsHint.${e.kind}`)}</span>
                  </div>
                  <span className={e.status === 'met' ? styles.pos : e.status === 'broken' ? styles.neg : styles.meta}>{t(`fans.status.${e.status}`)}</span>
                </div>
              ))}
            </Panel>
          </Section>
          <Section id="fans-rivals" label={t('fans.rivalsTitle')}>
            <Panel>
              {fans.rivals.length === 0 && <EmptyState text={t('fans.rivalsEmpty')} />}
              {fans.rivals.map((r) => (
                <div key={r.club.id} className={styles.row}>
                  <div className={styles.rowMain}>
                    <span className={styles.rowTitle}>{r.club.popularName}</span>
                    <span className={styles.meta}>
                      {r.last?.score
                        ? t('fans.lastMeeting', { home: r.last.home.shortName, away: r.last.away.shortName, h: r.last.score[0], a: r.last.score[1], date: formatDateShort(r.last.date, t) })
                        : t('fans.noMeeting')}
                    </span>
                  </div>
                  {r.last && (
                    <Button variant="ghost" onClick={() => r.last && open({ kind: 'match', id: r.last.id })}>
                      {t('fans.openMatch')}
                    </Button>
                  )}
                </div>
              ))}
            </Panel>
          </Section>
        </div>
        <Section id="fans-groups" label={t('fans.groupsTitle')} aside={t('fans.groupsHint')}>
          <Panel>
            {fans.groups.map((g) => (
              <div key={g.group} className={styles.bar}>
                <span>{t(`fans.groups.${g.group}`)}</span>
                <span className={styles.barTrack} role="img" aria-label={t('fans.groupShare', { group: t(`fans.groups.${g.group}`), value: g.pct })}>
                  <span style={{ width: `${g.pct}%` }} />
                </span>
                <span className="num">{t('fans.pct', { value: g.pct })}</span>
              </div>
            ))}
          </Panel>
        </Section>
      </div>
    </Screen>
  );
}
