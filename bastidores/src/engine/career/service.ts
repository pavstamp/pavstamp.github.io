import { addDays, toYmd, weekday, type GameDate } from '../core/gameDate';
import { add, cents, sub, type Cents } from '../core/money';
import type { Rng } from '../core/rng';
import { contractEndFor } from '../market/contracts';
import type { CommandMap, DomainEvent, EngineErrorCode } from '../commands/types';
import type { RolloverResult } from '../season/service';
import {
  DIRECTOR_ATTRIBUTES,
  type Application,
  type Club,
  type DirectorAttribute,
  type DirectorProfile,
  type JobOffer,
  type LeaveReason,
  type MessageParams,
  type MessageSender,
  type Message,
  type RelationKey,
  type Stint,
  type WorldState,
} from '../state/world';
import {
  ATTR_MAX,
  BACKGROUND_RULES,
  HIRE_SCORE,
  INTERVIEW_QUESTIONS,
  canManage,
  clampRep,
  course,
  directorWage,
  gainXp,
  interviewScore,
  optionsFor,
  presidentProfileOf,
} from './director';
import { VACANCY_DAYS } from './init';

export type CareerResult = { ok: true; events: DomainEvent[] } | { ok: false; code: EngineErrorCode };

export const MAX_APPLICATIONS = 3;
export const JOB_OFFER_DAYS = 10;
/** Sem voltar ao clube que deixou por um ano. */
export const RETURN_COOLDOWN_DAYS = 365;
/** Contrato de diretor: anos ao assumir e na renovação. */
export const CONTRACT_YEARS = 2;
/** A diretoria decide a renovação quando faltam estes dias. */
export const RENEWAL_NOTICE_DAYS = 120;
/** Confiança mínima do presidente para renovar. */
export const RENEWAL_TRUST = 45;
/** Chance de a procura por emprego vazar (o presidente não gosta). */
export const JOB_HUNT_LEAK = 0.2;
/** Chance mensal de cada clube trocar de diretor. */
export const MONTHLY_VACANCY_CHANCE = 0.004;

/** Mudança de reputação ao sair, por motivo. */
const LEAVE_REP: Readonly<Record<LeaveReason, number>> = { fired: -5, resigned: -1, contractEnded: 0, moved: 0 };

export interface CareerHost {
  readonly world: WorldState;
  readonly rng: Rng;
  post(from: MessageSender, key: string, params: MessageParams, opts?: { sender?: string | null; important?: boolean; link?: Message['link'] }): DomainEvent;
  react(key: RelationKey, delta: number, reason: string, params?: MessageParams): void;
  shiftPublicRep(delta: number): void;
  /** Assume o clube (finanças, clube vivo e pessoas reagem). */
  join(clubId: string): DomainEvent[];
  /** Deixa o clube atual: negociações e pendências são encerradas. */
  vacate(): void;
  leagueOf(clubId: string): { id: string; name: string; tier: number } | null;
  /** Posição esperada pela reputação, em fração da tabela (0 = topo). */
  expectedShare(clubId: string): number;
}

/**
 * Carreira do diretor (Fase 7): contrato e salário, currículo, reputação,
 * experiência e cursos, vagas, entrevistas, propostas e saídas.
 */
export class CareerService {
  constructor(private readonly host: CareerHost) {}

  private get world(): WorldState {
    return this.host.world;
  }
  private get today(): GameDate {
    return this.world.date;
  }
  get profile(): DirectorProfile {
    return this.world.career.profile;
  }
  private get jobs() {
    return this.world.jobs;
  }
  private nextId(prefix: string): string {
    this.jobs.seq += 1;
    return `${prefix}${this.jobs.seq}`;
  }
  private clubName(id: string): string {
    return this.world.clubs[id]?.name ?? id;
  }
  private current(): Stint | null {
    const h = this.profile.history;
    const last = h[h.length - 1];
    return last && last.to === null ? last : null;
  }

  // ------------------------------------------------------------- reputação

  shiftReputation(delta: number): void {
    this.profile.reputation = clampRep(this.profile.reputation + delta);
  }

  canManage(club: Club): boolean {
    return canManage(this.profile.reputation, club.reputation, this.profile.ignoreReputation);
  }

  /** Primeiro emprego: a escolha de clube no início da carreira. */
  isFirstJob(): boolean {
    return this.profile.history.length === 0;
  }

  // ------------------------------------------------------------- experiência

  /** Experiência pelo uso (GDD 3.1): negociar muito melhora Negociação. */
  gain(attribute: DirectorAttribute, amount: number): DomainEvent[] {
    const d = this.world.career.director;
    const r = gainXp(d[attribute], this.profile.xp[attribute] ?? 0, amount);
    d[attribute] = r.value;
    this.profile.xp[attribute] = r.xp;
    if (r.gained === 0) return [];
    return [
      this.host.post('career', 'attributeUp', { attribute: { key: `profile.attr.${attribute}` }, value: r.value }, { link: { kind: 'screen', id: 'profile' } }),
      { type: 'attributeUp', attribute },
    ];
  }

  /** Eventos do jogo que contam como prática. */
  onEvents(events: readonly DomainEvent[]): DomainEvent[] {
    const careerId = this.world.career.clubId;
    if (!careerId) return [];
    const out: DomainEvent[] = [];
    for (const e of events) {
      switch (e.type) {
        case 'transferCompleted':
          if (e.involvesCareerClub) out.push(...this.gain('negotiation', 2), ...this.gain('network', 1));
          break;
        case 'scoutReport':
          out.push(...this.gain('talent', 1));
          break;
        case 'meetingResolved': {
          const m = this.world.people.meetings.find((x) => x.id === e.meetingId);
          out.push(...this.gain(m?.topic.startsWith('press') ? 'communication' : 'relationships', m?.topic.startsWith('press') ? 2 : 1));
          break;
        }
        case 'boardDecision':
          out.push(...this.gain('politics', 1));
          break;
        case 'electionHeld':
          out.push(...this.gain('politics', 2));
          break;
        case 'sponsorSigned':
          out.push(...this.gain('finance', 1), ...this.gain('negotiation', 1));
          break;
        case 'loanTaken':
          out.push(...this.gain('finance', 1));
          break;
        case 'announced':
          out.push(...this.gain('communication', 1));
          break;
        case 'staffChanged':
          out.push(...this.gain('network', 1));
          break;
        case 'coachChanged':
          if (e.clubId === careerId) out.push(...this.gain('network', 1), ...this.gain('relationships', 1));
          break;
        default:
          break;
      }
    }
    return out;
  }

  // ------------------------------------------------------------- emprego

  /** Depois de assumir um clube: contrato, currículo, ajustes da trajetória. */
  onJoined(clubId: string, wageWeekly: Cents, years: number): void {
    const p = this.profile;
    p.contract = { wageWeekly, endDate: contractEndFor(this.today, years), renewalDecided: false };
    p.history.push({ clubId, from: this.today, to: null, reason: null, seasons: [], honours: [] });
    const rules = BACKGROUND_RULES[p.background];
    for (const [k, v] of Object.entries(rules.relations) as [RelationKey, number][]) this.host.react(k, v, 'background', { background: { key: `profile.background.${p.background}` } });
    const jobs = this.jobs;
    jobs.vacancies = jobs.vacancies.filter((v) => v.clubId !== clubId);
    for (const a of jobs.applications) if (a.status === 'interview' || a.status === 'waiting') a.status = 'withdrawn';
    for (const o of jobs.offers) if (o.status === 'pending') o.status = 'expired';
  }

  /** Saída do clube: fecha a passagem e abre a vaga. */
  onLeft(clubId: string, reason: LeaveReason): DomainEvent[] {
    const p = this.profile;
    const stint = this.current();
    if (stint) {
      stint.to = this.today;
      stint.reason = reason;
    }
    p.contract = null;
    this.shiftReputation(LEAVE_REP[reason]);
    if (!this.jobs.vacancies.some((v) => v.clubId === clubId)) {
      this.jobs.vacancies.push({ clubId, openedOn: this.today, closesOn: addDays(this.today, VACANCY_DAYS) });
    }
    return [{ type: 'directorLeft', clubId, reason }];
  }

  /** Sair por conta própria, para uma proposta ou não. */
  private leave(reason: LeaveReason): DomainEvent[] {
    const clubId = this.world.career.clubId;
    if (!clubId) return [];
    this.host.vacate();
    return this.onLeft(clubId, reason);
  }

  resign(): CareerResult {
    const clubId = this.world.career.clubId;
    if (!clubId) return { ok: false, code: 'noCareer' };
    const events = this.leave('resigned');
    events.unshift(this.host.post('career', 'resigned', { club: this.clubName(clubId) }, { important: true, link: { kind: 'screen', id: 'profile' } }));
    return { ok: true, events };
  }

  /** Motivo para não poder se candidatar a uma vaga (ou null). */
  applyBlock(clubId: string): EngineErrorCode | null {
    const club = this.world.clubs[clubId];
    if (!club) return 'unknownClub';
    if (clubId === this.world.career.clubId) return 'alreadyEmployed';
    if (!this.jobs.vacancies.some((v) => v.clubId === clubId)) return 'noVacancy';
    if (!this.canManage(club)) return 'reputationTooLow';
    const left = this.profile.history.find((s) => s.clubId === clubId && s.to !== null && s.to + RETURN_COOLDOWN_DAYS > this.today);
    if (left) return 'recentlyLeft';
    const active = this.jobs.applications.filter((a) => a.status === 'interview' || a.status === 'waiting');
    if (active.some((a) => a.clubId === clubId) || this.jobs.offers.some((o) => o.clubId === clubId && o.status === 'pending')) return 'alreadyApplied';
    if (active.length >= MAX_APPLICATIONS) return 'tooManyApplications';
    return null;
  }

  applyJob({ clubId }: CommandMap['applyJob']): CareerResult {
    const block = this.applyBlock(clubId);
    if (block) return { ok: false, code: block };
    const a: Application = { id: this.nextId('ap'), clubId, createdOn: this.today, status: 'interview', answers: [], fit: 0, decideOn: null };
    this.jobs.applications.push(a);
    return { ok: true, events: [] };
  }

  private application(id: string): Application | undefined {
    return this.jobs.applications.find((a) => a.id === id);
  }

  answerInterview({ applicationId, answer }: CommandMap['answerInterview']): CareerResult {
    const a = this.application(applicationId);
    if (!a) return { ok: false, code: 'unknownApplication' };
    if (a.status !== 'interview') return { ok: false, code: 'applicationClosed' };
    const question = INTERVIEW_QUESTIONS[a.answers.length];
    if (!question || !optionsFor(question).includes(answer)) return { ok: false, code: 'invalidOption' };
    a.answers.push(answer);
    if (a.answers.length < INTERVIEW_QUESTIONS.length) return { ok: true, events: [] };
    const club = this.world.clubs[a.clubId] as Club;
    const rng = this.host.rng;
    a.fit = interviewScore({
      answers: a.answers,
      profile: presidentProfileOf(this.world.seed, club.id),
      communication: this.world.career.director.communication,
      directorRep: this.profile.reputation,
      clubRep: club.reputation,
      noise: rng.normal(0, 6),
    });
    a.status = 'waiting';
    a.decideOn = addDays(this.today, rng.int(3, 7));
    const events: DomainEvent[] = [...this.gain('communication', 1)];
    // Empregado procurando emprego: às vezes vaza.
    if (this.world.career.clubId && rng.chance(JOB_HUNT_LEAK)) {
      this.host.react('president', -8, 'jobHunting', { club: club.name });
      events.push(this.host.post('president', 'jobHunting', { club: club.name }, { important: true }));
    }
    return { ok: true, events };
  }

  withdrawApplication({ applicationId }: CommandMap['withdrawApplication']): CareerResult {
    const a = this.application(applicationId);
    if (!a) return { ok: false, code: 'unknownApplication' };
    if (a.status !== 'interview' && a.status !== 'waiting') return { ok: false, code: 'applicationClosed' };
    a.status = 'withdrawn';
    return { ok: true, events: [] };
  }

  /** Proposta de um clube: salário pela reputação dele, dois anos. */
  private offer(clubId: string, approach: boolean): JobOffer {
    const club = this.world.clubs[clubId] as Club;
    const o: JobOffer = {
      id: this.nextId('jo'),
      clubId,
      createdOn: this.today,
      expiresOn: addDays(this.today, JOB_OFFER_DAYS),
      wageWeekly: directorWage(club.reputation),
      years: CONTRACT_YEARS,
      status: 'pending',
      approach,
    };
    this.jobs.offers.push(o);
    return o;
  }

  respondJobOffer({ offerId, accept }: CommandMap['respondJobOffer']): CareerResult {
    const o = this.jobs.offers.find((x) => x.id === offerId);
    if (!o) return { ok: false, code: 'unknownJobOffer' };
    if (o.status !== 'pending') return { ok: false, code: 'offerClosed' };
    if (!accept) {
      o.status = 'rejected';
      return { ok: true, events: [] };
    }
    if (!this.world.clubs[o.clubId]) return { ok: false, code: 'unknownClub' };
    o.status = 'accepted';
    const events: DomainEvent[] = [];
    const old = this.world.career.clubId;
    if (old) {
      events.push(...this.leave('moved'));
      events.unshift(this.host.post('career', 'movedOn', { club: this.clubName(old), next: this.clubName(o.clubId) }, { link: { kind: 'screen', id: 'profile' } }));
    }
    events.push(...this.host.join(o.clubId));
    this.onJoined(o.clubId, o.wageWeekly, o.years);
    return { ok: true, events };
  }

  // ------------------------------------------------------------- cursos

  startCourse({ courseId }: CommandMap['startCourse']): CareerResult {
    const p = this.profile;
    let c;
    try {
      c = course(courseId);
    } catch {
      return { ok: false, code: 'unknownCourse' };
    }
    if (p.coursesDone.includes(courseId)) return { ok: false, code: 'courseDone' };
    if (p.course) return { ok: false, code: 'courseActive' };
    if (p.reputation < c.minReputation) return { ok: false, code: 'reputationTooLow' };
    const cost = cents(c.costEuros * 100);
    if (p.savings < cost) return { ok: false, code: 'notEnoughCash' };
    p.savings = sub(p.savings, cost);
    p.course = { id: courseId, endsOn: addDays(this.today, c.days) };
    return { ok: true, events: [] };
  }

  // ------------------------------------------------------------- o dia

  onDay(): DomainEvent[] {
    const events: DomainEvent[] = [];
    const today = this.today;
    const p = this.profile;
    const jobs = this.jobs;
    const careerId = this.world.career.clubId;

    // Salário toda segunda, em dia.
    if (weekday(today) === 1 && p.contract && careerId) p.savings = add(p.savings, p.contract.wageWeekly);

    // Curso concluído.
    if (p.course && p.course.endsOn <= today) {
      const c = course(p.course.id);
      const d = this.world.career.director;
      for (const [k, v] of Object.entries(c.gains) as [DirectorAttribute, number][]) d[k] = Math.min(ATTR_MAX, d[k] + v);
      p.coursesDone.push(c.id);
      p.course = null;
      events.push(this.host.post('career', 'courseDone', { course: { key: `profile.courses.${c.id}.name` } }, { important: true, link: { kind: 'screen', id: 'profile' } }));
    }

    // Vagas: a IA contrata quando o prazo vence; de vez em quando abre outra.
    jobs.vacancies = jobs.vacancies.filter((v) => v.closesOn >= today || jobs.applications.some((a) => a.clubId === v.clubId && a.status === 'waiting'));
    if (toYmd(today).day === 1) {
      const rng = this.host.rng;
      for (const club of Object.values(this.world.clubs)) {
        if (club.id === careerId || jobs.vacancies.some((v) => v.clubId === club.id)) continue;
        if (rng.chance(MONTHLY_VACANCY_CHANCE)) jobs.vacancies.push({ clubId: club.id, openedOn: today, closesOn: addDays(today, VACANCY_DAYS) });
      }
      events.push(...this.approaches());
    }

    // Respostas das entrevistas.
    for (const a of jobs.applications) {
      if (a.status !== 'waiting' || a.decideOn === null || a.decideOn > today) continue;
      const name = this.clubName(a.clubId);
      const open = jobs.vacancies.some((v) => v.clubId === a.clubId);
      if (open && a.fit >= HIRE_SCORE) {
        a.status = 'offered';
        const o = this.offer(a.clubId, false);
        events.push(this.host.post('career', 'jobOffer', { club: name, wage: { money: o.wageWeekly } }, { important: true, link: { kind: 'screen', id: 'profile' } }), { type: 'jobOffered', offerId: o.id });
      } else {
        a.status = 'rejected';
        events.push(this.host.post('career', 'jobRejected', { club: name }, { important: true, link: { kind: 'screen', id: 'profile' } }));
      }
    }
    for (const o of jobs.offers) if (o.status === 'pending' && o.expiresOn < today) o.status = 'expired';
    // Listas curtas: o que já se resolveu há muito tempo sai.
    jobs.applications = jobs.applications.filter((a) => a.status === 'interview' || a.status === 'waiting' || addDays(a.createdOn, 120) > today);
    jobs.offers = jobs.offers.filter((o) => o.status === 'pending' || addDays(o.createdOn, 120) > today);

    events.push(...this.contractCheck());
    return events;
  }

  /** Convites diretos (GDD 3.1, propostas de outros clubes), no dia 1. */
  private approaches(): DomainEvent[] {
    const rng = this.host.rng;
    const p = this.profile;
    const careerId = this.world.career.clubId;
    const chance = careerId ? 0.15 + p.reputation / 300 : 0.5;
    if (!rng.chance(chance)) return [];
    const candidates = this.jobs.vacancies
      .map((v) => this.world.clubs[v.clubId])
      .filter((c): c is Club => !!c && c.id !== careerId && this.applyBlock(c.id) === null)
      // Convida quem cabe e não está muito abaixo do diretor.
      .filter((c) => canManage(p.reputation, c.reputation, false) && c.reputation >= p.reputation - 15);
    if (candidates.length === 0) return [];
    const club = rng.pick(candidates);
    const o = this.offer(club.id, true);
    return [this.host.post('career', 'jobApproach', { club: club.name, wage: { money: o.wageWeekly } }, { important: true, link: { kind: 'screen', id: 'profile' } }), { type: 'jobOffered', offerId: o.id }];
  }

  /** Renovação ou fim do contrato do diretor. */
  private contractCheck(): DomainEvent[] {
    const p = this.profile;
    const clubId = this.world.career.clubId;
    const c = p.contract;
    if (!clubId || !c) return [];
    const name = this.clubName(clubId);
    if (!c.renewalDecided && c.endDate - this.today <= RENEWAL_NOTICE_DAYS) {
      c.renewalDecided = true;
      if (this.world.career.relations.president >= RENEWAL_TRUST) {
        c.endDate = contractEndFor(c.endDate, CONTRACT_YEARS);
        c.wageWeekly = cents(Math.round((c.wageWeekly * 1.1) / 10_000) * 10_000);
        c.renewalDecided = false;
        return [this.host.post('president', 'directorRenewed', { club: name, until: { date: c.endDate } }, { important: true, link: { kind: 'screen', id: 'profile' } })];
      }
      return [this.host.post('president', 'directorNotRenewed', { club: name, until: { date: c.endDate } }, { important: true, link: { kind: 'screen', id: 'profile' } })];
    }
    if (c.endDate < this.today) {
      const events = this.leave('contractEnded');
      events.unshift(this.host.post('career', 'contractEnded', { club: name }, { important: true, link: { kind: 'screen', id: 'profile' } }));
      return events;
    }
    return [];
  }

  // ------------------------------------------------------------- temporada

  /**
   * Virada de temporada: currículo (posição, títulos, acesso, queda) e
   * reputação profissional. Também troca diretores nos clubes da IA que
   * foram mal.
   */
  onRollover(r: RolloverResult, goalPosition: number | null): DomainEvent[] {
    const events: DomainEvent[] = [];
    const careerId = this.world.career.clubId;
    const stint = this.current();
    const rng = this.host.rng;
    for (const league of r.record.leagues) {
      league.order.forEach((clubId, i) => {
        if (clubId === careerId || this.jobs.vacancies.some((v) => v.clubId === clubId)) return;
        const expected = this.host.expectedShare(clubId);
        const share = i / Math.max(1, league.order.length);
        const chance = share - expected > 0.25 ? 0.3 : 0.05;
        if (rng.chance(chance)) this.jobs.vacancies.push({ clubId, openedOn: this.today, closesOn: addDays(this.today, VACANCY_DAYS + rng.int(0, 20)) });
      });
    }
    if (!careerId || !stint) return events;
    const league = r.record.leagues.find((l) => l.order.includes(careerId));
    if (!league) return events;
    const position = league.order.indexOf(careerId) + 1;
    const target = goalPosition ?? position;
    stint.seasons.push({ season: r.record.season, competitionId: league.competitionId, position, target });
    let rep = position <= target ? 3 : position - target > 3 ? -3 : -1;
    if (position === 1) {
      stint.honours.push({ kind: 'league', competitionId: league.competitionId, season: r.record.season });
      rep += league.tier === 1 ? 8 : 4;
    }
    for (const cup of r.record.cups) {
      if (cup.championId !== careerId) continue;
      stint.honours.push({ kind: 'cup', competitionId: cup.competitionId, season: r.record.season });
      rep += 4;
    }
    const moved = r.moved.get(careerId);
    if (moved === 'promoted') {
      stint.honours.push({ kind: 'promotion', competitionId: league.competitionId, season: r.record.season });
      rep += 4;
    } else if (moved === 'relegated') {
      stint.honours.push({ kind: 'relegation', competitionId: league.competitionId, season: r.record.season });
      rep -= 6;
    }
    this.shiftReputation(rep);
    if (rep !== 0) this.host.shiftPublicRep(Math.sign(rep) * Math.min(5, Math.abs(rep)));
    return events;
  }

  /** Total de títulos (liga e copa) no currículo. */
  titles(): number {
    return this.profile.history.reduce((n, s) => n + s.honours.filter((h) => h.kind === 'league' || h.kind === 'cup').length, 0);
  }

  attributes(): { key: DirectorAttribute; value: number; xp: number }[] {
    const d = this.world.career.director;
    return DIRECTOR_ATTRIBUTES.map((key) => ({ key, value: d[key], xp: this.profile.xp[key] ?? 0 }));
  }
}
