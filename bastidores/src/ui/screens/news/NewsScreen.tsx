import { useTranslation } from 'react-i18next';
import type { NewsItemView } from '../../../engine';
import { Button } from '../../components/Button';
import { Meter } from '../../components/Meter';
import { PositionTag } from '../../components/PositionTag';
import { EmptyState, Panel, Screen, ScreenHeader, Section } from '../../components/Screen';
import { Stars } from '../../components/Stars';
import { useEngineQuery } from '../../hooks/useEngineQuery';
import { useGameActions } from '../../hooks/useGameActions';
import { formatDateShort, formatMoney } from '../../format';
import { messageParams } from '../../messageParams';
import { usePanel } from '../../stores/panel';
import { useSession } from '../../stores/session';
import { useToasts } from '../../stores/toasts';
import { NoClub } from '../life/parts';
import styles from '../life/life.module.css';

const ALERT_KINDS = new Set<NewsItemView['kind']>(['leak', 'critique', 'protest']);

/** Notícias e redes (GDD 7.3): imprensa, rumores, vazamentos e o feed da torcida. */
export function NewsScreen() {
  const { t, i18n } = useTranslation();
  const news = useEngineQuery('news', { limit: 60 });
  const { act } = useGameActions();
  const busy = useSession((s) => s.busy);
  if (news === undefined) return null;
  if (news === null) return <NoClub title={t('nav.items.news')} subtitle={t('news.subtitle')} />;

  return (
    <Screen>
      <ScreenHeader title={t('nav.items.news')} subtitle={t('news.subtitle')} />
      <div className={styles.columns}>
        <div className={styles.stack}>
          <Section id="news-press" label={t('news.press')} aside={t('news.count', { count: news.items.length })}>
            <Panel>
              {news.items.length === 0 && <EmptyState text={t('news.empty')} />}
              {news.items.map((n) => (
                <NewsRow key={n.id} item={n} />
              ))}
            </Panel>
          </Section>
        </div>
        <div className={styles.stack}>
          <Section id="news-rep" label={t('news.publicRep')}>
            <Panel>
              <div className={styles.row}>
                <div className={styles.rowMain}>
                  <span className={styles.rowTitle}>{t(`relations.bands.${news.publicBand}`)}</span>
                  <span className={styles.meta}>{t('news.publicRepHint')}</span>
                </div>
                <Meter value={news.publicRep} label={t('news.publicRep')} warnBelow={40} badBelow={25} />
              </div>
            </Panel>
          </Section>
          <Section id="news-announce" label={t('news.announceTitle')}>
            <Panel>
              {news.announceable.length === 0 && <EmptyState text={t('news.announceEmpty')} />}
              {news.announceable.map((a) => (
                <div key={a.playerId} className={styles.row}>
                  <div className={styles.rowMain}>
                    <span className={styles.rowTitle}>{a.name}</span>
                    <span className={styles.meta}>
                      <PositionTag position={a.position} />
                      <Stars value={a.stars} />
                      <span>{t('news.arrived', { date: formatDateShort(a.arrived, t) })}</span>
                    </span>
                  </div>
                  <Button
                    variant="primary"
                    disabled={busy}
                    onClick={async () => {
                      const r = await act({ type: 'announceSigning', playerId: a.playerId });
                      const ev = r?.ok ? r.events.find((e) => e.type === 'announced') : undefined;
                      if (ev && ev.type === 'announced') {
                        useToasts.getState().push(t('news.announced', { likes: ev.likes.toLocaleString(i18n.language), income: formatMoney(ev.income, t, i18n.language) }), 'pos');
                      }
                    }}
                  >
                    {t('news.announce', { name: a.name })}
                  </Button>
                </div>
              ))}
            </Panel>
          </Section>
          <Section id="news-feed" label={t('news.feed')}>
            <Panel>
              {news.feed.length === 0 && <EmptyState text={t('news.feedEmpty')} />}
              {news.feed.map((p) => (
                <div key={p.id} className={styles.post}>
                  <div className={styles.postHead}>
                    <span className={[styles.author, p.author === 'club' && styles.clubAuthor].filter(Boolean).join(' ')}>{p.name}</span>
                    <span className="num">{formatDateShort(p.date, t)}</span>
                  </div>
                  <span className={styles.headline}>{t(`news.posts.${p.key}`, messageParams(p.params, t, i18n.language))}</span>
                  <span className={styles.meta}>
                    <span>{t(`news.authors.${p.author}`)}</span>
                    <span className="num">{t('news.likes', { count: p.likes, value: p.likes.toLocaleString(i18n.language) })}</span>
                  </span>
                </div>
              ))}
            </Panel>
          </Section>
        </div>
      </div>
    </Screen>
  );
}

export function NewsRow({ item }: { item: NewsItemView }) {
  const { t, i18n } = useTranslation();
  const open = usePanel((s) => s.open);
  const j = item.journalist;
  return (
    <div className={styles.post}>
      <div className={styles.postHead}>
        <span className={[styles.kind, ALERT_KINDS.has(item.kind) && styles.kindAlert].filter(Boolean).join(' ')}>{t(`news.kinds.${item.kind}`)}</span>
        <span className="num">{formatDateShort(item.date, t)}</span>
      </div>
      <span className={styles.headline}>{t(`news.items.${item.key}`, messageParams(item.params, t, i18n.language))}</span>
      <span className={styles.meta}>
        {j ? (
          <>
            <span>{t('news.byline', { name: j.name, outlet: j.outlet })}</span>
            <span>{t('news.credibility', { value: j.credibility })}</span>
          </>
        ) : (
          <span>{t('news.noByline')}</span>
        )}
        {item.kind === 'rumor' && <span className={styles.warn}>{t('news.unconfirmed')}</span>}
        {item.playerId && (
          <Button variant="ghost" onClick={() => open({ kind: 'player', id: item.playerId as string })}>
            {t('news.openPlayer')}
          </Button>
        )}
      </span>
    </div>
  );
}
