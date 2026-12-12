import { useMemo, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import type { Cents, CoachCard, CoachOverview, RequestView } from '../../../engine';
import { Button } from '../../components/Button';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { DataTable, columnHelper, type Columns } from '../../components/DataTable';
import { Field, MoneyInput, Select } from '../../components/Field';
import { EmptyState, Panel, Screen, ScreenHeader, Section } from '../../components/Screen';
import { useEngineQuery } from '../../hooks/useEngineQuery';
import { useGameActions } from '../../hooks/useGameActions';
import { usePanel } from '../../stores/panel';
import { useSession } from '../../stores/session';
import { formatDateMedium, formatDateShort, formatMoney } from '../../format';
import { messageParams } from '../../messageParams';
import { RelationCard } from '../home/RelationCard';
import { StaffSlotRow } from '../staff/StaffSlotRow';
import styles from './CoachScreen.module.css';

const col = columnHelper<CoachCard>();
const YEARS = [1, 2, 3] as const;
const ATTRS = ['quality', 'youthFocus', 'temperament', 'rigidity'] as const;

/** Técnico (GDD 4.2): ele escala; você contrata, cobra, apoia e demite. */
export function CoachScreen() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const overview = useEngineQuery('coachOverview', {});
  const candidates = useEngineQuery('coachCandidates', {});
  const openPanel = usePanel((s) => s.open);
  const busy = useSession((s) => s.busy);
  const { act } = useGameActions();
  const [firing, setFiring] = useState(false);
  const [interim, setInterim] = useState<'assistant' | 'youth'>('assistant');
  const money = (v: Cents) => formatMoney(v, t, i18n.language);
  const canInterview = overview?.coach?.interim === true || overview?.coach === null;

  const columns = useMemo<Columns<CoachCard>>(
    () => [
      col.accessor('name', { header: () => t('coach.colName'), cell: (c) => <span className={styles.strong}>{c.getValue()}</span>, meta: { width: 'minmax(160px, 1.4fr)' }, sortFn: 'text' }),
      col.accessor((r) => r.club?.popularName ?? '', {
        id: 'club',
        header: () => t('coach.colClub'),
        cell: (c) => <span className={c.row.original.club ? undefined : styles.muted}>{c.row.original.club?.popularName ?? t('coach.free')}</span>,
        meta: { width: 'minmax(120px, 1fr)' },
        sortFn: 'text',
      }),
      col.accessor('reputation', { header: () => t('coach.colRep'), cell: (c) => <span className="num">{c.getValue()}</span>, meta: { width: '88px', align: 'end' } }),
      col.accessor('quality', { header: () => t('coach.colQuality'), cell: (c) => <span className="num">{c.getValue()}</span>, meta: { width: '72px', align: 'end' } }),
      col.accessor('style', { header: () => t('coach.colStyle'), cell: (c) => t(`coach.style.${c.getValue()}`), meta: { width: '120px' } }),
      col.accessor('demand', { header: () => t('coach.colDemand'), cell: (c) => <span className="num">{t('common.perWeek', { value: money(c.getValue()) })}</span>, meta: { width: '104px', align: 'end' } }),
      col.accessor('buyout', {
        header: () => t('coach.colBuyout'),
        cell: (c) => <span className="num">{c.getValue() > 0 ? money(c.getValue()) : t('coach.free')}</span>,
        meta: { width: '96px', align: 'end' },
      }),
      col.display({
        id: 'action',
        header: () => '',
        cell: (c) => (
          <Button
            variant="ghost"
            disabled={busy || !canInterview || overview?.interview !== null}
            onClick={async (e) => {
              e.stopPropagation();
              const r = await act({ type: 'startInterview', coachId: c.row.original.id });
              if (r?.ok) {
                const opened = r.events.find((ev) => ev.type === 'meetingOpened');
                if (opened?.type === 'meetingOpened') openPanel({ kind: 'meeting', id: opened.meetingId });
              }
            }}
          >
            {t('coach.interview')}
          </Button>
        ),
        meta: { width: '112px', align: 'end' },
      }),
    ],
    [t, i18n.language, busy, canInterview, overview?.interview],
  );

  if (overview === undefined) return null;
  if (overview === null) {
    return (
      <Screen>
        <ScreenHeader title={t('nav.items.coach')} subtitle={t('coach.subtitle')} />
        <Panel>
          <EmptyState text={t('coach.noClub')} />
        </Panel>
      </Screen>
    );
  }

  const coach = overview.coach;
  const firable = coach !== null && !coach.interim;
  const headerActions = coach && !coach.interim && (
    <div className={styles.headerActions}>
      {overview.openMeetingId ? (
        <Button variant="primary" onClick={() => openPanel({ kind: 'meeting', id: overview.openMeetingId! })}>
          {t('coach.openMeeting')}
        </Button>
      ) : overview.canMeet ? (
        <Button
          variant="primary"
          disabled={busy}
          onClick={async () => {
            const r = await act({ type: 'requestMeeting', topic: 'coachCheckIn' });
            const opened = r?.ok ? r.events.find((ev) => ev.type === 'meetingOpened') : undefined;
            if (opened?.type === 'meetingOpened') openPanel({ kind: 'meeting', id: opened.meetingId });
          }}
        >
          {t('coach.meet')}
        </Button>
      ) : (
        overview.nextMeetingOn && <span className={styles.muted}>{t('coach.meetAgain', { date: formatDateShort(overview.nextMeetingOn, t) })}</span>
      )}
      {firable && (
        <Button variant="danger" disabled={busy} onClick={() => setFiring(true)}>
          {t('coach.fire', { name: coach.name })}
        </Button>
      )}
    </div>
  );

  return (
    <Screen>
      <ScreenHeader title={coach ? coach.name : t('nav.items.coach')} subtitle={t('coach.subtitle')} actions={headerActions} />

      {coach?.interim && <p className={styles.banner}>{t('coach.interimBanner', { name: coach.name })}</p>}
      {!coach && <p className={styles.banner}>{t('coach.noCoach')}</p>}
      {overview.ultimatum && <p className={styles.bannerWarn}>{t('coach.ultimatum', overview.ultimatum)}</p>}

      {overview.interview && <InterviewPanel overview={overview} />}

      <div className={styles.columns}>
        <div className={styles.stack}>
          {coach && (
            <Section id="coach-profile" label={t('coach.profile')}>
              <Panel>
                <CoachProfile coach={coach} />
              </Panel>
            </Section>
          )}

          <Section id="coach-requests" label={t('coach.requests')}>
            <Panel>
              {overview.requests.length === 0 ? (
                <EmptyState text={t('coach.requestsEmpty')} />
              ) : (
                <ul className={styles.requests}>
                  {overview.requests.map((r) => (
                    <RequestRow key={r.id} request={r} />
                  ))}
                </ul>
              )}
            </Panel>
          </Section>

          <Section
            id="coach-staff"
            label={t('coach.staffTitle')}
            aside={
              <Button variant="ghost" onClick={() => void navigate({ to: '/game/$screen', params: { screen: 'staff' } })}>
                {t('coach.manageStaff')}
              </Button>
            }
          >
            <Panel>
              {overview.technical.map((slot) => (
                <StaffSlotRow key={slot.role} slot={slot} />
              ))}
            </Panel>
          </Section>
        </div>

        {overview.trust && (
          <Section id="coach-trust" label={t('coach.trust')}>
            <Panel>
              <RelationCard relation={overview.trust} />
            </Panel>
          </Section>
        )}
      </div>

      <Section id="coach-candidates" label={t('coach.candidates')} aside={canInterview ? t('coach.candidatesHint') : t('errors.coachInPlace')}>
        <DataTable data={candidates ?? []} columns={columns} label={t('coach.candidates')} getRowId={(c) => c.id} initialSorting={[{ id: 'reputation', desc: true }]} maxHeight={420} />
      </Section>

      <ConfirmDialog
        open={firing}
        title={coach ? t('coach.fireTitle', { name: coach.name }) : ''}
        body={overview.hasAssistant ? t('coach.fireBody', { cost: money(overview.releaseCost) }) : t('coach.fireBodyShort', { cost: money(overview.releaseCost) })}
        confirmLabel={coach ? t('coach.fire', { name: coach.name }) : ''}
        cancelLabel={coach ? t('coach.keep', { name: coach.name }) : ''}
        onCancel={() => setFiring(false)}
        onConfirm={() => {
          setFiring(false);
          void act({ type: 'fireCoach', interim: overview.hasAssistant ? interim : 'youth' });
        }}
      >
        {overview.hasAssistant && (
          <fieldset className={styles.choice}>
            {(['assistant', 'youth'] as const).map((k) => (
              <label key={k} className={styles.choiceItem}>
                <input type="radio" name="interim" value={k} checked={interim === k} onChange={() => setInterim(k)} />
                {t(k === 'assistant' ? 'coach.interimAssistant' : 'coach.interimYouth')}
              </label>
            ))}
          </fieldset>
        )}
      </ConfirmDialog>
    </Screen>
  );
}

function CoachProfile({ coach }: { coach: CoachCard }) {
  const { t, i18n } = useTranslation();
  return (
    <div className={styles.profile}>
      <dl className={styles.kv}>
        <div>
          <dt>{t('coach.styleLabel')}</dt>
          <dd>{t(`coach.style.${coach.style}`)}</dd>
        </div>
        <div>
          <dt>{t('coach.formation')}</dt>
          <dd className="num">{coach.formation}</dd>
        </div>
        <div>
          <dt>{t('coach.age')}</dt>
          <dd className="num">{coach.age}</dd>
        </div>
        <div>
          <dt>{t('coach.nationality')}</dt>
          <dd>{coach.nationality}</dd>
        </div>
        <div>
          <dt>{t('coach.contract')}</dt>
          <dd className="num">{coach.contract ? t('coach.until', { date: formatDateMedium(coach.contract.endDate, t) }) : t('coach.noContract')}</dd>
        </div>
        <div>
          <dt>{t('coach.wage')}</dt>
          <dd className="num">{coach.contract ? t('common.perWeek', { value: formatMoney(coach.contract.wageWeekly, t, i18n.language) }) : t('common.none')}</dd>
        </div>
      </dl>
      <div className={styles.attrs}>
        {ATTRS.map((k) => (
          <div key={k} className={styles.attr}>
            <span>{t(`coach.attrs.${k}`)}</span>
            <span className={styles.attrBar} role="meter" aria-valuemin={1} aria-valuemax={20} aria-valuenow={coach[k]} aria-label={t(`coach.attrs.${k}`)}>
              <span style={{ width: `${(coach[k] / 20) * 100}%` }} />
            </span>
            <span className="num">{coach[k]}</span>
          </div>
        ))}
        <div className={styles.attr}>
          <span>{t('coach.attrs.reputation')}</span>
          <span className={styles.attrBar} role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={coach.reputation} aria-label={t('coach.attrs.reputation')}>
            <span style={{ width: `${coach.reputation}%` }} />
          </span>
          <span className="num">{coach.reputation}</span>
        </div>
      </div>
    </div>
  );
}

function RequestRow({ request: r }: { request: RequestView }) {
  const { t, i18n } = useTranslation();
  const { act } = useGameActions();
  const busy = useSession((s) => s.busy);
  const params = messageParams(r.params, t, i18n.language);
  const statusClass = r.status === 'fulfilled' || r.status === 'accepted' ? styles.ok : r.status === 'failed' || r.status === 'refused' ? styles.bad : styles.muted;
  return (
    <li className={styles.request}>
      <div className={styles.requestText}>
        <span className={styles.strong}>{t(`messages.request.${r.kind}.subject`, params)}</span>
        <span className={styles.muted}>{t('coach.deadline', { date: formatDateShort(r.deadline, t) })}</span>
      </div>
      <span className={statusClass}>{t(`coach.status.${r.status}`)}</span>
      <div className={styles.requestActions}>
        {r.status === 'open' && (
          <>
            <Button variant="primary" disabled={busy} onClick={() => void act({ type: 'respondRequest', requestId: r.id, action: 'accept' })}>
              {t('coach.accept')}
            </Button>
            <Button disabled={busy} onClick={() => void act({ type: 'respondRequest', requestId: r.id, action: 'refuse' })}>
              {t('coach.refuse')}
            </Button>
          </>
        )}
      </div>
    </li>
  );
}

function InterviewPanel({ overview }: { overview: CoachOverview }) {
  const { t, i18n } = useTranslation();
  const openPanel = usePanel((s) => s.open);
  const { act } = useGameActions();
  const busy = useSession((s) => s.busy);
  const iv = overview.interview!;
  const [wage, setWage] = useState<Cents | null>(iv.demand);
  const [years, setYears] = useState(2);
  const money = (v: Cents) => formatMoney(v, t, i18n.language);
  const tooLow = wage === null || wage < Math.round(iv.demand * 0.9);

  return (
    <Section id="coach-interview" label={t('coach.interview')} aside={iv.coach.name}>
      <Panel>
        <div className={styles.interview}>
          {iv.meetingOpen ? (
            <div className={styles.interviewRow}>
              <span>{iv.coach.name}</span>
              <Button variant="primary" onClick={() => openPanel({ kind: 'meeting', id: iv.meetingId })}>
                {t('coach.interviewContinue')}
              </Button>
            </div>
          ) : iv.accepted ? (
            <>
              <p>{t('coach.interviewAccepted', { name: iv.coach.name, date: formatDateShort(iv.until, t) })}</p>
              <div className={styles.hireForm}>
                <Field label={t('coach.wageField')} hint={t('coach.demandHint', { wage: t('common.perWeek', { value: money(iv.demand) }) })}>
                  {(id) => <MoneyInput id={id} value={wage} onChange={setWage} locale={i18n.language} invalid={tooLow} />}
                </Field>
                <Field label={t('coach.yearsField')}>
                  {(id) => (
                    <Select id={id} value={years} onChange={(e) => setYears(Number(e.target.value))}>
                      {YEARS.map((n) => (
                        <option key={n} value={n}>
                          {t('common.years', { count: n })}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
                <Button variant="primary" disabled={busy || wage === null} onClick={() => wage !== null && void act({ type: 'hireCoach', coachId: iv.coach.id, wageWeekly: wage, years })}>
                  {t('coach.hire', { name: iv.coach.name })}
                </Button>
              </div>
              {iv.coach.club && iv.coach.buyout > 0 && <p className={styles.muted}>{t('coach.buyoutHint', { club: iv.coach.club.popularName, amount: money(iv.coach.buyout) })}</p>}
            </>
          ) : (
            <p>{t('coach.interviewDeclined', { name: iv.coach.name })}</p>
          )}
        </div>
      </Panel>
    </Section>
  );
}
