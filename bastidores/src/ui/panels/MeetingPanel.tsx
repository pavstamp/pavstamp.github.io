import { useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import type { MeetingView } from '../../engine';
import { Button } from '../components/Button';
import { useEngineQuery } from '../hooks/useEngineQuery';
import { useGameActions } from '../hooks/useGameActions';
import { usePanel } from '../stores/panel';
import { useSession } from '../stores/session';
import { formatDateShort, formatMoney } from '../format';
import styles from './Panel.module.css';
import m from './MeetingPanel.module.css';

const SIGNED = new Intl.NumberFormat('en', { signDisplay: 'exceptZero' });

function optionLabel(meeting: MeetingView, option: string): string {
  return meeting.topic === 'interview' ? `meetings.interview.options.${option}` : `meetings.${meeting.topic}.options.${option}`;
}

function promptKey(meeting: MeetingView, step: number): string {
  return meeting.topic === 'interview' ? `meetings.interview.prompt${step}` : `meetings.${meeting.topic}.prompt`;
}

/**
 * Reunião como conversa (GDD 6.3): a fala no alto, três ou quatro respostas
 * embaixo e, depois da escolha, o que mudou em cada relação.
 */
export function MeetingPanel({ id }: { id: string }) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const meeting = useEngineQuery('meeting', { meetingId: id });
  const busy = useSession((s) => s.busy);
  const close = usePanel((s) => s.close);
  const { act } = useGameActions();
  if (meeting === undefined) return null;
  if (meeting === null) return <p className={`${styles.block} ${styles.muted}`}>{t('errors.unknownMeeting')}</p>;

  const speaker = meeting.speakerName ?? t(`meetings.speakers.${meeting.speaker}`);
  const done = meeting.status !== 'open';
  const interest = meeting.effects.find((e) => e.target === 'interest');
  const effects = meeting.effects.filter((e) => e.target !== 'interest' && e.delta !== 0);
  const answered = meeting.answers.map((answer, step) => ({ answer, step }));

  return (
    <>
      <div className={styles.hero}>
        <div className={styles.heroText}>
          <p className={`${styles.heroName} display`}>{t(`meetings.${meeting.topic}.title`)}</p>
          <p className={styles.heroMeta}>
            <span>{t('meetings.with', { name: speaker })}</span>
            {meeting.playerName && <span>{t('meetings.about', { player: meeting.playerName })}</span>}
            {!done && <span>{t('meetings.until', { date: formatDateShort(meeting.expiresOn, t) })}</span>}
            {meeting.steps > 1 && !done && <span>{t('meetings.step', { n: meeting.step + 1, total: meeting.steps })}</span>}
          </p>
        </div>
      </div>

      <div className={styles.block}>
        <ol className={m.thread}>
          {answered.map(({ answer, step }) => (
            <li key={step} className={m.turn}>
              <p className={m.them}>
                <span className={m.who}>{speaker}</span>
                {t(promptKey(meeting, step))}
              </p>
              <p className={m.you}>
                <span className={m.who}>{t('meetings.yourAnswer')}</span>
                {t(optionLabel(meeting, answer))}
              </p>
              {meeting.topic !== 'interview' && (
                <p className={m.them}>
                  <span className={m.who}>{speaker}</span>
                  {t(`meetings.${meeting.topic}.replies.${answer}`)}
                </p>
              )}
            </li>
          ))}
          {!done && (
            <li className={m.turn}>
              <p className={m.them}>
                <span className={m.who}>{speaker}</span>
                {t(promptKey(meeting, meeting.step))}
              </p>
            </li>
          )}
        </ol>
        {meeting.status === 'expired' && <p className={styles.muted}>{t('meetings.expired')}</p>}
      </div>

      {!done && (
        <div className={styles.block}>
          <div className={m.options} role="group" aria-label={t('meetings.yourAnswer')}>
            {meeting.options.map((option) => (
              <button key={option} type="button" className={m.option} disabled={busy} onClick={() => void act({ type: 'chooseOption', meetingId: meeting.id, option })}>
                {t(optionLabel(meeting, option))}
              </button>
            ))}
          </div>
        </div>
      )}

      {meeting.status === 'done' && (
        <div className={styles.block}>
          {meeting.topic !== 'interview' && <h3 className={styles.blockTitle}>{t('meetings.effects')}</h3>}
          {effects.length === 0 ? (
            meeting.topic !== 'interview' && <p className={styles.muted}>{t('meetings.noEffects')}</p>
          ) : (
            <ul className={styles.list}>
              {effects.map((e) => (
                <li key={e.target} className={m.effect}>
                  <span>{t(`meetings.targets.${e.target}`)}</span>
                  <span className={`num ${e.delta > 0 ? m.up : m.down}`}>{SIGNED.format(e.delta)}</span>
                </li>
              ))}
            </ul>
          )}
          {interest && <p className={styles.muted}>{t('meetings.interview.interest', { value: interest.delta })}</p>}
          {meeting.interview?.accepted && (
            <p className={styles.muted}>{t('meetings.interview.demand', { wage: t('common.perWeek', { value: formatMoney(meeting.interview.demand, t, i18n.language) }) })}</p>
          )}
          {meeting.outcome && <p>{t(`meetings.outcome.${meeting.outcome}`)}</p>}
          <div className={styles.actions}>
            {meeting.topic === 'interview' && meeting.interview?.accepted ? (
              <Button
                variant="primary"
                onClick={() => {
                  close();
                  void navigate({ to: '/game/$screen', params: { screen: 'coach' } });
                }}
              >
                {t('coach.hire', { name: meeting.interview.coach.name })}
              </Button>
            ) : (
              <Button onClick={close}>{t('meetings.close')}</Button>
            )}
          </div>
        </div>
      )}
    </>
  );
}
