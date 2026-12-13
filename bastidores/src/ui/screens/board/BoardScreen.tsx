import { useTranslation } from 'react-i18next';
import type { BoardGoalView } from '../../../engine';
import { Button } from '../../components/Button';
import { EmptyState, Panel, Screen, ScreenHeader, Section } from '../../components/Screen';
import { useEngineQuery } from '../../hooks/useEngineQuery';
import { useGameActions } from '../../hooks/useGameActions';
import { formatDateShort, formatMoney } from '../../format';
import { useSession } from '../../stores/session';
import { NoClub, Progress, Stat } from '../life/parts';
import styles from '../life/life.module.css';

/** Diretoria (GDD 7.1): presidente, conselho, metas, aprovações e eleições. */
export function BoardScreen() {
  const { t, i18n } = useTranslation();
  const board = useEngineQuery('board', {});
  const relations = useEngineQuery('relations', {});
  const { act } = useGameActions();
  const busy = useSession((s) => s.busy);
  if (board === undefined) return null;
  if (board === null) return <NoClub title={t('nav.items.board')} subtitle={t('board.subtitle')} />;
  const money = (v: Parameters<typeof formatMoney>[0]) => formatMoney(v, t, i18n.language);
  const president = relations?.find((r) => r.key === 'president');
  const council = relations?.find((r) => r.key === 'board');
  const campaign = board.election?.campaign ?? null;

  const goalText = (g: BoardGoalView) => {
    const subject = g.subject ? t(`facilities.kinds.${g.subject}`) : '';
    const progress = g.kind === 'positiveBalance' ? money(g.progress as never) : g.progress;
    return {
      title: t(`board.goalsLong.${g.kind}`, { target: g.target, subject }),
      progress: t(`board.goalProgress.${g.kind}`, { value: progress, target: g.target }),
      ratio: g.kind === 'positiveBalance' ? (g.progress >= 0 ? 1 : 0) : g.target > 0 ? g.progress / g.target : 0,
    };
  };

  return (
    <Screen>
      <ScreenHeader title={t('nav.items.board')} subtitle={t('board.subtitle')} />
      <div className={styles.stats}>
        <Stat label={t('board.president')} value={board.president.name} hint={t('board.since', { profile: t(`board.profiles.${board.president.profile}`), date: formatDateShort(board.president.since, t) })} />
        <Stat
          label={t('board.trust')}
          value={president ? t(`relations.words.president.${president.band}`) : t('common.none')}
          hint={council ? t('board.councilMood', { word: t(`relations.words.board.${council.band}`) }) : undefined}
        />
        <Stat label={t('board.model')} value={t(`clubModel.${board.model}`)} hint={t(`board.profileHint.${board.president.profile}`)} />
      </div>

      {board.autonomyCut && <p className={styles.note}>{t('board.autonomyCut')}</p>}

      <div className={styles.columns}>
        <div className={styles.stack}>
          <Section id="board-goals" label={t('board.goalsTitle')}>
            <Panel>
              {board.required && (
                <div className={styles.row}>
                  <div className={styles.rowMain}>
                    <span className={styles.rowTitle}>{t('board.required', { goal: t(`expectation.${board.required.expectation}`), position: board.required.position })}</span>
                    <span className={styles.meta}>
                      <span>{t('board.mandatory')}</span>
                      <span>{board.required.current !== null ? t('board.currentPosition', { position: board.required.current }) : t('board.notStarted')}</span>
                    </span>
                  </div>
                  {board.required.current !== null && (
                    <span className={board.required.current <= board.required.position ? styles.pos : styles.neg}>
                      {board.required.current <= board.required.position ? t('board.onTrack') : t('board.offTrack')}
                    </span>
                  )}
                </div>
              )}
              {board.desired.map((g) => {
                const text = goalText(g);
                return (
                  <div key={g.kind} className={styles.row}>
                    <div className={styles.rowMain}>
                      <span className={styles.rowTitle}>{text.title}</span>
                      <span className={styles.meta}>
                        <span>{t('board.desired')}</span>
                        <span className="num">{text.progress}</span>
                      </span>
                      {g.status === 'open' && <Progress value={text.ratio} label={text.progress} />}
                    </div>
                    <span className={g.status === 'met' ? styles.pos : g.status === 'missed' ? styles.neg : styles.meta}>{t(`board.status.${g.status}`)}</span>
                  </div>
                );
              })}
            </Panel>
          </Section>

          <Section id="board-approvals" label={t('board.approvalsTitle')} aside={t('board.thresholds', { transfer: money(board.thresholds.transfer), work: money(board.thresholds.work) })}>
            <Panel>
              {board.approvals.length === 0 && <EmptyState text={t('board.approvalsEmpty')} />}
              {board.approvals.map((a, i) => (
                <div key={`${a.date}-${i}`} className={styles.row}>
                  <div className={styles.rowMain}>
                    <span className={styles.rowTitle}>{t(`board.approvalKinds.${a.kind}`)}</span>
                    <span className={styles.meta}>
                      <span>{formatDateShort(a.date, t)}</span>
                      <span className="num">{money(a.amount)}</span>
                    </span>
                  </div>
                  <span className={a.approved ? styles.pos : styles.neg}>{a.approved ? t('board.approved') : t('board.rejected')}</span>
                </div>
              ))}
            </Panel>
          </Section>
        </div>

        <div className={styles.stack}>
          <Section id="board-council" label={t('board.council')}>
            <Panel>
              <div className={styles.post}>
                <div className={styles.split} role="img" aria-label={t('board.splitLabel', { situation: board.situationPct, opposition: 100 - board.situationPct })}>
                  <span className={styles.splitA} style={{ width: `${board.situationPct}%` }} />
                  <span className={styles.splitB} />
                </div>
                <div className={styles.legend}>
                  <span>{t('board.situation', { value: board.situationPct })}</span>
                  <span>{t('board.opposition', { value: 100 - board.situationPct })}</span>
                </div>
              </div>
            </Panel>
          </Section>

          <Section id="board-election" label={t('board.electionTitle')}>
            <Panel>
              {!board.election && <EmptyState text={t('board.noElections')} />}
              {board.election && !campaign && <EmptyState text={t('board.nextElection', { date: formatDateShort(board.election.date, t) })} />}
              {board.election && campaign && (
                <>
                  <div className={styles.post}>
                    <span>{t('board.campaign', { date: formatDateShort(board.election.date, t) })}</span>
                    <span className={styles.meta}>{campaign.supported ? t('board.decided') : t('board.supportHint')}</span>
                  </div>
                  <div className={styles.candidates}>
                    {campaign.candidates.map((c) => (
                      <div key={c.id} className={[styles.candidate, campaign.supported === c.id && styles.candidateBacked].filter(Boolean).join(' ')}>
                        <span className={styles.rowTitle}>{c.name}</span>
                        <span className={styles.meta}>
                          <span>{c.incumbent ? t('board.incumbent') : t('board.challenger')}</span>
                          <span>{t(`board.profiles.${c.profile}`)}</span>
                        </span>
                        {campaign.supported === null && (
                          <Button variant="secondary" disabled={busy} onClick={() => void act({ type: 'supportCandidate', candidateId: c.id })}>
                            {t('board.support', { name: c.name })}
                          </Button>
                        )}
                        {campaign.supported === c.id && <span className={styles.pos}>{t('board.backed')}</span>}
                      </div>
                    ))}
                  </div>
                </>
              )}
            </Panel>
          </Section>
        </div>
      </div>
    </Screen>
  );
}
