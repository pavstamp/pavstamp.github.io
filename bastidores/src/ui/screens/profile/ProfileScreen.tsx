import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { ApplicationView, ClubRef, JobOfferView, ProfileView, StintView } from '../../../engine';
import { Button } from '../../components/Button';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { Crest } from '../../components/Crest';
import { EmptyState, Panel, Screen, ScreenHeader, Section } from '../../components/Screen';
import { useEngineQuery } from '../../hooks/useEngineQuery';
import { useGameActions } from '../../hooks/useGameActions';
import { useSession } from '../../stores/session';
import { useToasts } from '../../stores/toasts';
import { usePanel } from '../../stores/panel';
import { formatDateShort, formatMoney } from '../../format';
import { Progress, Stat } from '../life/parts';
import life from '../life/life.module.css';
import dialogStyles from '../../components/ConfirmDialog.module.css';
import styles from './ProfileScreen.module.css';

/** Meu perfil (GDD 3.2 e 3.3): currículo, atributos, cursos e o mercado de diretores. */
export function ProfileScreen() {
  const { t, i18n } = useTranslation();
  const profile = useEngineQuery('profile', {});
  const jobs = useEngineQuery('jobs', {});
  const summary = useSession((s) => s.summary);
  const busy = useSession((s) => s.busy);
  const { act } = useGameActions();
  const toast = useToasts((s) => s.push);
  const [interviewId, setInterviewId] = useState<string | null>(null);
  const [moveOffer, setMoveOffer] = useState<JobOfferView | null>(null);
  const [resignOpen, setResignOpen] = useState(false);

  if (!profile || !jobs || !summary) return null;
  const money = (v: Parameters<typeof formatMoney>[0]) => formatMoney(v, t, i18n.language);
  const date = (d: Parameters<typeof formatDateShort>[0]) => formatDateShort(d, t);
  const name = profile.nickname ?? `${profile.firstName} ${profile.lastName}`;
  const openOffers = jobs.offers.filter((o) => o.status === 'pending');
  const liveApps = jobs.applications.filter((a) => a.status === 'interview' || a.status === 'waiting' || a.status === 'offered');
  const pastApps = jobs.applications.filter((a) => a.status === 'rejected' || a.status === 'withdrawn');
  const vacancies = [...jobs.vacancies].sort((a, b) => Number(b.canApply) - Number(a.canApply) || a.reputation - b.reputation);
  const interview = jobs.applications.find((a) => a.id === interviewId && a.status === 'interview') ?? null;

  async function accept(offer: JobOfferView) {
    const r = await act({ type: 'respondJobOffer', offerId: offer.id, accept: true });
    if (r?.ok) toast(t('profile.toast.signed', { club: offer.club.name }), 'pos');
  }

  async function apply(club: ClubRef) {
    const r = await act({ type: 'applyJob', clubId: club.id });
    if (!r?.ok) return;
    toast(t('profile.toast.applied', { club: club.name }), 'pos');
  }

  async function resign() {
    setResignOpen(false);
    const club = profile?.club;
    const r = await act({ type: 'resign' });
    if (r?.ok && club) toast(t('profile.toast.resigned', { club: club.name }), 'neutral');
  }

  return (
    <Screen>
      <ScreenHeader
        title={t('nav.items.profile')}
        subtitle={t('profile.subtitle')}
        actions={
          profile.club ? (
            <Button variant="ghost" onClick={() => setResignOpen(true)} disabled={busy}>
              {t('profile.resign')}
            </Button>
          ) : undefined
        }
      />

      <div className={life.stats}>
        <Stat
          label={t('profile.director')}
          value={name}
          hint={`${t('profile.ageNation', { age: profile.age, nation: t(`nation.${profile.nationality}`) })} · ${t(`profile.background.${profile.background}`)}`}
        />
        <Stat
          label={t('profile.reputation')}
          value={profile.reputation}
          hint={profile.ignoreReputation ? t('profile.reachAll') : t('profile.reach', { value: profile.reachRep })}
        />
        <Stat
          label={t('profile.contract')}
          value={profile.club ? profile.club.popularName : t('profile.noContract')}
          hint={profile.contract ? t('profile.wage', { value: money(profile.contract.wageWeekly), date: date(profile.contract.endDate) }) : undefined}
        />
        <Stat
          label={t('profile.savingsLabel')}
          value={money(profile.savings)}
          hint={`${t('profile.publicRep', { value: profile.publicRep })} · ${t('profile.titles', { count: profile.titles })}`}
        />
      </div>

      <div className={life.columns}>
        <div className={life.stack}>
          {openOffers.length > 0 && (
            <Section id="profile-offers" label={t('profile.offersTitle')} aside={String(openOffers.length)}>
              <Panel>
                {openOffers.map((o) => (
                  <div key={o.id} className={life.row}>
                    <ClubLine club={o.club}>
                      <span className={life.meta}>
                        {o.approach && <span className={life.warn}>{t('profile.approach')}</span>}
                        <span>{t('profile.offerMeta', { league: o.leagueName, rep: o.reputation })}</span>
                        <span className="num">{t('profile.offerTerms', { wage: money(o.wageWeekly), years: o.years })}</span>
                        <span>{t('profile.offerExpires', { date: date(o.expiresOn) })}</span>
                      </span>
                    </ClubLine>
                    <div className={life.actions}>
                      <Button disabled={busy} onClick={() => void act({ type: 'respondJobOffer', offerId: o.id, accept: false })}>
                        {t('profile.rejectOffer')}
                      </Button>
                      <Button variant="primary" disabled={busy} onClick={() => (profile.club ? setMoveOffer(o) : void accept(o))}>
                        {t('profile.acceptOffer')}
                      </Button>
                    </div>
                  </div>
                ))}
              </Panel>
            </Section>
          )}

          <Section
            id="profile-applications"
            label={t('profile.applicationsTitle')}
            aside={t('profile.applicationsAside', { count: liveApps.filter((a) => a.status !== 'offered').length, max: jobs.maxApplications })}
          >
            <Panel>
              {liveApps.length + pastApps.length === 0 && <EmptyState text={t('profile.applicationsEmpty')} />}
              {[...liveApps, ...pastApps].map((a) => (
                <div key={a.id} className={life.row}>
                  <ClubLine club={a.club}>
                    <span className={life.meta}>
                      <span className={a.status === 'offered' ? life.pos : a.status === 'rejected' ? life.neg : undefined}>
                        {t(`profile.appStatus.${a.status}`, { date: a.decideOn ? date(a.decideOn) : '' })}
                      </span>
                      <span>{t(`board.profiles.${a.presidentProfile}`)}</span>
                    </span>
                    {a.status === 'interview' && <Progress value={a.step / a.steps} label={t('profile.interview.step', { n: a.step + 1, total: a.steps, profile: t(`board.profiles.${a.presidentProfile}`) })} />}
                  </ClubLine>
                  <div className={life.actions}>
                    {(a.status === 'interview' || a.status === 'waiting') && (
                      <Button variant="ghost" disabled={busy} onClick={() => void act({ type: 'withdrawApplication', applicationId: a.id })}>
                        {t('profile.withdraw')}
                      </Button>
                    )}
                    {a.status === 'interview' && (
                      <Button variant="primary" disabled={busy} onClick={() => setInterviewId(a.id)}>
                        {t('profile.continueInterview')}
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </Panel>
          </Section>

          <Section id="profile-vacancies" label={t('profile.vacanciesTitle')} aside={jobs.vacancies.length ? String(jobs.vacancies.length) : undefined}>
            <Panel>
              {jobs.vacancies.length === 0 && <EmptyState text={t('profile.vacanciesEmpty')} />}
              {vacancies.map((v) => (
                <div key={v.club.id} className={life.row}>
                  <ClubLine club={v.club}>
                    <span className={life.meta}>
                      <span>{t('profile.vacancyMeta', { league: v.leagueName, rep: v.reputation, profile: t(`board.profiles.${v.presidentProfile}`) })}</span>
                      <span className="num">{t('profile.vacancyTerms', { wage: money(v.wageWeekly), date: date(v.closesOn) })}</span>
                    </span>
                  </ClubLine>
                  <div className={life.actions}>
                    {v.canApply ? (
                      <Button variant="primary" disabled={busy} onClick={() => void apply(v.club)}>
                        {t('profile.apply')}
                      </Button>
                    ) : (
                      <span className={life.meta}>{v.blocked ? t(`profile.blocked.${v.blocked}`, { defaultValue: t('profile.blocked.unknownClub') }) : null}</span>
                    )}
                  </div>
                </div>
              ))}
            </Panel>
          </Section>

          <History profile={profile} />
        </div>

        <div className={life.stack}>
          <Section id="profile-attributes" label={t('profile.attributesTitle')} aside={t('profile.attributesAside')}>
            <Panel>
              {profile.attributes.map((a) => {
                const label = t(`profile.attr.${a.key}`);
                const xpText = a.value >= 20 ? t('profile.max') : t('profile.xp', { xp: a.xp, next: a.next });
                return (
                  <div key={a.key} className={styles.attr} title={t(`profile.attrHint.${a.key}`)}>
                    <span className={styles.attrName}>{label}</span>
                    <span className={`${styles.attrValue} num`}>{a.value}</span>
                    <Progress value={a.value >= 20 ? 1 : a.xp / a.next} label={`${label}: ${xpText}`} />
                    <span className={styles.attrXp}>{xpText}</span>
                  </div>
                );
              })}
            </Panel>
          </Section>

          <Section id="profile-courses" label={t('profile.coursesTitle')} aside={t('profile.coursesAside')}>
            <Panel>
              {profile.courses.map((c) => (
                <div key={c.id} className={life.row}>
                  <div className={life.rowMain}>
                    <span className={life.rowTitle}>{t(`profile.courses.${c.id}.name`)}</span>
                    <span className={life.meta}>
                      <span>{c.gains.map((g) => t('profile.gain', { points: g.points, attribute: t(`profile.attr.${g.attribute}`) })).join(' · ')}</span>
                      <span className="num">{t('profile.courseCost', { cost: money(c.cost), days: c.days })}</span>
                    </span>
                  </div>
                  {c.status === 'available' ? (
                    <Button
                      disabled={busy}
                      onClick={() =>
                        void act({ type: 'startCourse', courseId: c.id }).then((r) => {
                          if (r?.ok) toast(t('profile.toast.courseStarted', { course: t(`profile.courses.${c.id}.name`) }), 'pos');
                        })
                      }
                    >
                      {t('profile.startCourse')}
                    </Button>
                  ) : (
                    <span className={c.status === 'done' ? life.pos : c.status === 'active' ? life.warn : life.meta}>
                      {t(`profile.courseStatus.${c.status}`, { date: c.endsOn ? date(c.endsOn) : '', value: c.minReputation })}
                    </span>
                  )}
                </div>
              ))}
            </Panel>
          </Section>
        </div>
      </div>

      {interview && <InterviewDialog app={interview} onClose={() => setInterviewId(null)} />}

      <ConfirmDialog
        open={moveOffer !== null}
        title={t('profile.moveTitle', { club: profile.club?.name ?? '', next: moveOffer?.club.name ?? '' })}
        body={t('profile.moveBody')}
        confirmLabel={t('profile.moveConfirm', { next: moveOffer?.club.popularName ?? '' })}
        cancelLabel={t('profile.moveCancel')}
        onConfirm={() => {
          const o = moveOffer;
          setMoveOffer(null);
          if (o) void accept(o);
        }}
        onCancel={() => setMoveOffer(null)}
      />
      <ConfirmDialog
        open={resignOpen}
        title={t('profile.resignTitle', { club: profile.club?.name ?? '' })}
        body={t('profile.resignBody')}
        confirmLabel={t('profile.resignConfirm')}
        cancelLabel={t('profile.resignCancel')}
        onConfirm={() => void resign()}
        onCancel={() => setResignOpen(false)}
      />
    </Screen>
  );
}

/** Escudo e nome do clube (abre a ficha no painel), com linhas de apoio abaixo. */
function ClubLine({ club, children }: { club: ClubRef; children?: ReactNode }) {
  const openPanel = usePanel((s) => s.open);
  return (
    <div className={styles.clubLine}>
      <Crest initials={club.shortName} color={club.primaryColor} secondary={club.secondaryColor} size={28} />
      <div className={life.rowMain}>
        <button type="button" className={styles.clubName} onClick={() => openPanel({ kind: 'club', id: club.id })}>
          {club.name}
        </button>
        {children}
      </div>
    </div>
  );
}

function History({ profile }: { profile: ProfileView }) {
  const { t } = useTranslation();
  const stints = [...profile.history].reverse();
  const line = (s: StintView) =>
    `${t('profile.period', { from: formatDateShort(s.from, t), to: s.to ? formatDateShort(s.to, t) : t('profile.current') })}${s.reason ? ` · ${t(`profile.reasons.${s.reason}`)}` : ''}`;
  return (
    <Section id="profile-history" label={t('profile.historyTitle')}>
      <Panel>
        {stints.length === 0 && <EmptyState text={t('profile.historyEmpty')} />}
        {stints.map((s, i) => (
          <div key={`${s.club.id}-${s.from}-${i}`} className={life.post}>
            <ClubLine club={s.club}>
              <span className={life.meta}>{line(s)}</span>
            </ClubLine>
            {(s.seasons.length > 0 || s.honours.length > 0) && (
              <ul className={styles.list}>
                {s.honours.map((h, j) => (
                  <li key={`h${j}`} className={h.kind === 'relegation' ? life.neg : life.pos}>
                    {t(`profile.honours.${h.kind}`, { competition: h.competition, season: h.season })}
                  </li>
                ))}
                {s.seasons.map((x, j) => (
                  <li key={`s${j}`} className="num">
                    {t('profile.seasonLine', { season: x.season, competition: x.competition, position: x.position, target: x.target })}
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </Panel>
    </Section>
  );
}

/** Entrevista: três perguntas, uma resposta por vez (GDD 3.3). */
function InterviewDialog({ app, onClose }: { app: ApplicationView; onClose: () => void }) {
  const { t } = useTranslation();
  const { act } = useGameActions();
  const busy = useSession((s) => s.busy);
  const toast = useToasts((s) => s.push);
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    return () => {
      if (d?.open) d.close();
    };
  }, []);

  async function answer(option: string) {
    const last = app.step + 1 >= app.steps;
    const r = await act({ type: 'answerInterview', applicationId: app.id, answer: option });
    if (r?.ok && last) {
      toast(t('profile.toast.interviewDone'), 'pos');
      onClose();
    }
  }

  const profileName = t(`board.profiles.${app.presidentProfile}`);
  return (
    <dialog
      ref={ref}
      className={dialogStyles.dialog}
      aria-labelledby="interview-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div className={dialogStyles.body}>
        <h2 id="interview-title" className={dialogStyles.title}>
          {t('profile.interview.title', { club: app.club.name })}
        </h2>
        <p className={dialogStyles.text}>{t('profile.interview.step', { n: app.step + 1, total: app.steps, profile: profileName })}</p>
        {app.question && <p className={styles.question}>{t(`profile.interview.questions.${app.question}`)}</p>}
        <div className={styles.options}>
          {app.options.map((o) => (
            <Button key={o} className={styles.option} disabled={busy} onClick={() => void answer(o)}>
              {t(`profile.interview.options.${o}`)}
            </Button>
          ))}
        </div>
      </div>
      <div className={dialogStyles.actions}>
        <Button variant="ghost" onClick={onClose}>
          {t('profile.interview.later')}
        </Button>
      </div>
    </dialog>
  );
}
