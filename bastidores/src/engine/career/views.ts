import { cents } from '../core/money';
import { ageOn } from '../people/ability';
import type { ApplicationView, ClubRef, CourseView, JobsView, ProfileView, VacancyView } from '../commands/types';
import type { Club, DirectorAttribute, WorldState } from '../state/world';
import { COURSES, INTERVIEW_QUESTIONS, REPUTATION_MARGIN, directorWage, optionsFor, presidentProfileOf, xpToNext } from './director';
import { MAX_APPLICATIONS, type CareerService } from './service';

export interface CareerViewsHost {
  readonly world: WorldState;
  readonly career: CareerService;
  clubRef(id: string): ClubRef;
  leagueOf(clubId: string): { id: string; name: string; tier: number } | null;
  competitionName(id: string): string;
}

/** Leituras da tela Meu perfil (Fase 7). */
export class CareerViews {
  constructor(private readonly host: CareerViewsHost) {}

  private get world(): WorldState {
    return this.host.world;
  }

  profile(): ProfileView {
    const w = this.world;
    const p = w.career.profile;
    const today = w.date;
    const clubId = w.career.clubId;
    const busy = p.course !== null;
    const courses: CourseView[] = COURSES.map((c) => {
      const cost = cents(c.costEuros * 100);
      const status: CourseView['status'] =
        p.course?.id === c.id
          ? 'active'
          : p.coursesDone.includes(c.id)
            ? 'done'
            : p.reputation < c.minReputation
              ? 'locked'
              : busy
                ? 'busy'
                : p.savings < cost
                  ? 'tooExpensive'
                  : 'available';
      return {
        id: c.id,
        gains: (Object.entries(c.gains) as [DirectorAttribute, number][]).map(([attribute, points]) => ({ attribute, points })),
        cost,
        days: c.days,
        minReputation: c.minReputation,
        status,
        endsOn: p.course?.id === c.id ? p.course.endsOn : null,
      };
    });
    return {
      firstName: p.firstName,
      lastName: p.lastName,
      nickname: p.nickname,
      age: ageOn(p.birthDate, today),
      birthDate: p.birthDate,
      nationality: p.nationality,
      background: p.background,
      reputation: p.reputation,
      publicRep: w.life.press.publicRep,
      reachRep: p.ignoreReputation ? 100 : Math.min(100, p.reputation + REPUTATION_MARGIN),
      ignoreReputation: p.ignoreReputation,
      attributes: this.host.career.attributes().map((a) => ({ ...a, next: a.value >= 20 ? 0 : xpToNext(a.value) })),
      savings: p.savings,
      club: clubId ? this.host.clubRef(clubId) : null,
      contract: clubId && p.contract ? { wageWeekly: p.contract.wageWeekly, endDate: p.contract.endDate } : null,
      history: [...p.history].reverse().map((s) => ({
        club: this.host.clubRef(s.clubId),
        from: s.from,
        to: s.to,
        reason: s.reason,
        seasons: s.seasons.map((x) => ({ season: x.season, competition: this.host.competitionName(x.competitionId), position: x.position, target: x.target })),
        honours: s.honours.map((h) => ({ kind: h.kind, competition: this.host.competitionName(h.competitionId), season: h.season })),
      })),
      courses,
      titles: this.host.career.titles(),
    };
  }

  jobs(): JobsView {
    const w = this.world;
    const career = this.host.career;
    const vacancies: VacancyView[] = w.jobs.vacancies
      .map((v) => {
        const club = w.clubs[v.clubId];
        if (!club) return null;
        const league = this.host.leagueOf(club.id);
        const blocked = career.applyBlock(club.id);
        return {
          club: this.host.clubRef(club.id),
          leagueName: league?.name ?? '',
          tier: league?.tier ?? 1,
          reputation: club.reputation,
          presidentProfile: presidentProfileOf(w.seed, club.id),
          wageWeekly: directorWage(club.reputation),
          closesOn: v.closesOn,
          canApply: blocked === null,
          blocked,
        };
      })
      .filter((v): v is VacancyView => v !== null)
      .sort((a, b) => Number(b.canApply) - Number(a.canApply) || b.reputation - a.reputation);
    const applications: ApplicationView[] = w.jobs.applications.map((a) => {
      const q = a.status === 'interview' ? INTERVIEW_QUESTIONS[a.answers.length] : undefined;
      return {
        id: a.id,
        club: this.host.clubRef(a.clubId),
        status: a.status,
        createdOn: a.createdOn,
        decideOn: a.decideOn,
        question: q ?? null,
        step: a.answers.length,
        steps: INTERVIEW_QUESTIONS.length,
        options: q ? optionsFor(q) : [],
        presidentProfile: presidentProfileOf(w.seed, a.clubId),
      };
    });
    const offers = w.jobs.offers.map((o) => {
      const club = w.clubs[o.clubId] as Club | undefined;
      return {
        id: o.id,
        club: this.host.clubRef(o.clubId),
        leagueName: this.host.leagueOf(o.clubId)?.name ?? '',
        reputation: club?.reputation ?? 0,
        wageWeekly: o.wageWeekly,
        years: o.years,
        expiresOn: o.expiresOn,
        approach: o.approach,
        status: o.status,
      };
    });
    return { vacancies, applications: applications.reverse(), offers: [...offers].reverse(), maxApplications: MAX_APPLICATIONS };
  }
}
