import { addDays, gameDate, toYmd, weekday, type GameDate } from '../core/gameDate';
import { cents, ZERO, type Cents } from '../core/money';
import type { Rng } from '../core/rng';
import type { CommandMap, DomainEvent, EngineErrorCode } from '../commands/types';
import { contractEndFor, releaseCost } from '../market/contracts';
import { roundWage } from '../market/negotiation';
import type { MarketService } from '../market/service';
import type { Treasury } from '../finance/treasury';
import { ageOn } from './ability';
import { NAME_POOLS, type NamePool } from '../data/names';
import { agentFee, agentInterestBonus, commissionPct, NEUTRAL_AGENT } from './agents';
import {
  ACCEPT_INTEREST,
  coachBuyout,
  coachDemand,
  coachReleaseCost,
  COACH_WAGE_FLOOR,
  INTERVIEW_DAYS,
  INTERVIEW_STEPS,
  interimCoach,
  interviewFit,
  interviewInterest,
} from './coaches';
import { isValidOption, MEETING_OPTIONS, MEETING_SPEAKER, resolveOption } from './meetings';
import { NEUTRAL, PRESIDENT_WARNING, scaled, shift, skillFactor, snapshotWeek } from './relations';
import {
  COMPLAIN_COOLDOWN,
  COMPLAIN_TRUST,
  isFulfilled,
  isOpen,
  marketDeadline,
  MAX_OPEN_REQUESTS,
  REQUEST_CHANCE,
  RESIGN_CHANCE,
  RESIGN_TRUST,
  STAFF_REQUEST_DAYS,
  TRUST,
} from './requests';
import { REQUEST_STAFF_LEVEL, staffEffects, staffWage, staffWouldJoin, type StaffEffects } from './staff';
import {
  type Club,
  type Coach,
  type CoachRequest,
  type Fixture,
  type Meeting,
  type MeetingTopic,
  type MessageParams,
  type MessageSender,
  type Message,
  type PeopleState,
  type Player,
  type RelationKey,
  type Staff,
  type StaffRole,
  type WorldState,
} from '../state/world';

export type PeopleResult = { readonly ok: true; readonly events: DomainEvent[] } | { readonly ok: false; readonly code: EngineErrorCode };

export interface PeopleHost {
  readonly world: WorldState;
  readonly rng: Rng;
  readonly market: MarketService;
  squadOf(clubId: string): readonly Player[];
  /** Jogos do clube já disputados na liga, em ordem. */
  playedFixtures(clubId: string): readonly Fixture[];
  standing(clubId: string): { readonly position: number; readonly played: number; readonly teams: number } | null;
  goalFor(clubId: string): NonNullable<WorldState['career']['goal']>;
  hasNextFixture(clubId: string): boolean;
  playerName(p: Player): string;
  readonly treasury: Treasury;
  /** Reputação pública do diretor (Fase 6): devolve a mudança aplicada. */
  shiftPublicRep(delta: number): number;
}

export const MESSAGE_LIMIT = 300;
/** Reunião não atendida expira e quem pediu fica chateado. */
export const MEETING_DAYS = 7;
export const COACH_MEETING_COOLDOWN = 14;
export const PRESIDENT_REVIEW_COOLDOWN = 45;
export const COACH_PRESSURE_COOLDOWN = 30;
export const BAD_RUN_LOSSES = 3;
export const COMPLAINT_COOLDOWN = 60;
export const COMPLAINT_CHANCE = 0.35;
/** Intervalo mínimo entre reclamações de jogadores diferentes. */
export const SQUAD_COMPLAINT_GAP = 28;
export const PROMISE_DAYS = 30;
export const PROMISE_STARTS = 2;
/** Abaixo desta confiança o técnico ignora as promessas do diretor. */
export const PROMISE_TRUST = 35;
export const ULTIMATUM_MATCHES = 3;
export const ULTIMATUM_POINTS = 5;
export const AGENT_OFFER_CHANCE = 0.15;
export const AGENT_THREAT_COOLDOWN = 60;
export const AI_SACK_CHANCE = 0.18;
export const AI_SACK_MIN_PLAYED = 8;
/** Nova chefia: o técnico espera duas semanas antes do primeiro pedido. */
export const NEW_JOB_GRACE = 14;

const fail = (code: EngineErrorCode): PeopleResult => ({ ok: false, code });
const done = (events: DomainEvent[]): PeopleResult => ({ ok: true, events });
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/**
 * Pessoas do clube (GDD 5.3 a 5.5, 7.6): técnico, funcionários, agentes,
 * mensagens, reuniões e as relações do diretor. Tudo o que o diretor faz
 * passa por aqui para virar humor, memória e consequência.
 */
export class PeopleService {
  private staffIndex = new Map<string, Map<StaffRole, Staff>>();

  constructor(private readonly host: PeopleHost) {
    this.reindexStaff();
  }

  private get world(): WorldState {
    return this.host.world;
  }
  private get p(): PeopleState {
    return this.host.world.people;
  }
  private get today(): GameDate {
    return this.host.world.date;
  }
  private get careerId(): string | null {
    return this.host.world.career.clubId;
  }
  private get director() {
    return this.world.career.director;
  }
  private club(id: string | null): Club | undefined {
    return id ? this.world.clubs[id] : undefined;
  }
  private nextId(prefix: string): string {
    this.p.seq += 1;
    return `${prefix}${this.p.seq}`;
  }

  // ------------------------------------------------------------ funcionários

  reindexStaff(): void {
    this.staffIndex.clear();
    for (const s of Object.values(this.world.staff)) {
      if (!s.clubId) continue;
      let roles = this.staffIndex.get(s.clubId);
      if (!roles) this.staffIndex.set(s.clubId, (roles = new Map()));
      const current = roles.get(s.role);
      if (!current || current.level < s.level) roles.set(s.role, s);
    }
  }

  staffIn(clubId: string, role: StaffRole): Staff | null {
    return this.staffIndex.get(clubId)?.get(role) ?? null;
  }

  effects(clubId: string | null): StaffEffects {
    return staffEffects((role) => (clubId ? (this.staffIn(clubId, role)?.level ?? null) : null));
  }

  /** Técnico efetivo na partida: a comissão soma à qualidade. */
  coachForMatch(club: Club): Coach | null {
    const coach = club.coachId ? (this.world.coaches[club.coachId] ?? null) : null;
    if (!coach) return null;
    return { ...coach, quality: clamp(coach.quality + this.effects(club.id).coachBonus, 1, 20) };
  }

  /** Prometidos: o técnico dá preferência se confia no diretor. */
  favoredFor(clubId: string): ReadonlySet<string> | undefined {
    if (clubId !== this.careerId || !this.p.promises.length) return undefined;
    if (this.world.career.relations.coach < PROMISE_TRUST) return undefined;
    return new Set(this.p.promises.map((x) => x.playerId));
  }

  // ---------------------------------------------------------------- agentes

  agentRelation(agentId: string): number {
    return this.p.agentRelations[agentId] ?? NEUTRAL_AGENT;
  }

  private shiftAgent(agentId: string | null, delta: number): void {
    if (!agentId || !this.world.agents[agentId]) return;
    this.p.agentRelations[agentId] = clamp(Math.round(this.agentRelation(agentId) + scaled(delta, this.director.network)), 0, 100);
  }

  agentInterest(p: Player): number {
    return p.agentId ? agentInterestBonus(this.agentRelation(p.agentId)) : 0;
  }

  commissionPctFor(p: Player): number | null {
    const agent = p.agentId ? this.world.agents[p.agentId] : undefined;
    return agent ? commissionPct(agent, this.agentRelation(agent.id)) : null;
  }

  agentCommission(p: Player, fee: Cents, wageWeekly: Cents | null): Cents {
    const pct = this.commissionPctFor(p);
    return pct === null ? ZERO : agentFee(pct, fee, wageWeekly);
  }

  // --------------------------------------------------------------- mensagens

  post(
    from: MessageSender,
    key: string,
    params: MessageParams,
    opts: { sender?: string | null; important?: boolean; read?: boolean; link?: Message['link'] } = {},
  ): DomainEvent {
    const message: Message = {
      id: this.nextId('m'),
      date: this.today,
      from,
      sender: opts.sender ?? null,
      key,
      params,
      important: opts.important ?? false,
      read: opts.read ?? false,
      link: opts.link ?? null,
    };
    this.p.messages.push(message);
    if (this.p.messages.length > MESSAGE_LIMIT) this.p.messages.splice(0, this.p.messages.length - MESSAGE_LIMIT);
    return { type: 'message', messageId: message.id, important: message.important && !message.read };
  }

  markRead({ messageId }: CommandMap['markRead']): PeopleResult {
    if (messageId) {
      const m = this.p.messages.find((x) => x.id === messageId);
      if (!m) return fail('unknownMessage');
      m.read = true;
    } else {
      for (const m of this.p.messages) m.read = true;
    }
    return done([]);
  }

  /** Reação vinda de outro serviço (finanças): mesmo caminho das internas. */
  react(key: RelationKey, delta: number, reason: string, params: MessageParams = {}): void {
    this.relation(key, delta, reason, params);
  }

  private relation(key: RelationKey, delta: number, reason: string, params: MessageParams = {}): void {
    shift(this.world.career, this.p, this.today, key, delta, reason, params);
  }

  private coachName(c: Coach): string {
    return `${c.firstName} ${c.lastName}`;
  }

  private careerCoach(): Coach | null {
    const club = this.club(this.careerId);
    return club?.coachId ? (this.world.coaches[club.coachId] ?? null) : null;
  }

  // -------------------------------------------------------------- carreira

  /** Assumir um clube: relações neutras, meta da diretoria e boas-vindas. */
  onTakeJob(clubId: string): DomainEvent[] {
    const career = this.world.career;
    for (const k of Object.keys(career.relations) as RelationKey[]) career.relations[k] = NEUTRAL;
    career.goal = this.host.goalFor(clubId);
    career.hiredOn = this.today;
    const p = this.p;
    for (const r of p.requests) if (isOpen(r)) r.status = 'cancelled';
    for (const m of p.meetings) if (m.status === 'open') m.status = 'expired';
    p.ultimatum = null;
    p.interview = null;
    p.promises = [];
    p.relationLog = [];
    p.weekly = [];
    p.reviewedSeason = null;
    p.cooldowns['coachRequests'] = addDays(this.today, NEW_JOB_GRACE);
    snapshotWeek(career, p, this.today);
    const club = this.world.clubs[clubId] as Club;
    return [
      this.post(
        'president',
        'welcome',
        { club: club.name, goal: { key: `expectation.${career.goal.expectation}` }, position: career.goal.position },
        { important: true },
      ),
    ];
  }

  /** O presidente perdeu a confiança: o diretor está fora (GDD 7.1). */
  checkFired(): DomainEvent[] {
    const clubId = this.careerId;
    if (!clubId || this.world.career.relations.president > 0) return [];
    const club = this.world.clubs[clubId] as Club;
    this.vacate();
    return [this.post('president', 'fired', { club: club.name }, { important: true }), { type: 'directorFired', clubId }];
  }

  /** O diretor deixa o clube: pendências, negociações e listas se encerram. */
  vacate(): void {
    const career = this.world.career;
    career.clubId = null;
    career.goal = null;
    const p = this.p;
    for (const r of p.requests) if (isOpen(r)) r.status = 'cancelled';
    for (const m of p.meetings) if (m.status === 'open') m.status = 'expired';
    p.ultimatum = null;
    p.interview = null;
    p.promises = [];
    const market = this.world.market;
    for (const n of market.negotiations) {
      if (n.stage === 'closed') continue;
      n.stage = 'closed';
      n.outcome = 'withdrawn';
    }
    for (const o of market.offers) if (o.status === 'pending') o.status = 'withdrawn';
    market.listings = {};
    market.missions = [];
  }

  /** Temporada nova no clube do diretor: meta nova da diretoria. */
  newSeason(): void {
    const clubId = this.careerId;
    if (clubId) this.world.career.goal = this.host.goalFor(clubId);
  }

  // -------------------------------------------------------------- reuniões

  private openMeeting(topic: MeetingTopic, subjectId: string | null, playerId: string | null = null, days = MEETING_DAYS): Meeting {
    const meeting: Meeting = {
      id: this.nextId('r'),
      topic,
      subjectId,
      playerId,
      createdOn: this.today,
      expiresOn: addDays(this.today, days),
      status: 'open',
      step: 0,
      answers: [],
      effects: [],
      outcome: null,
    };
    this.p.meetings.push(meeting);
    if (this.p.meetings.length > 120) this.p.meetings.splice(0, this.p.meetings.length - 120);
    return meeting;
  }

  /** Coletiva de imprensa (Fase 6): convite na caixa de entrada, vale por 3 dias. */
  openPressConference(topic: 'pressSigning' | 'pressWindow' | 'pressCrisis', playerId: string | null): DomainEvent[] {
    if (!this.careerId || this.hasOpenMeeting(topic)) return [];
    const m = this.openMeeting(topic, null, playerId, 3);
    const player = playerId ? this.world.players[playerId] : undefined;
    return [
      this.post('board', `press.${topic}`, player ? { player: this.host.playerName(player) } : {}, { important: true, link: { kind: 'meeting', id: m.id } }),
    ];
  }

  private hasOpenMeeting(topic: MeetingTopic, subjectId: string | null = null): boolean {
    return this.p.meetings.some((m) => m.status === 'open' && m.topic === topic && (subjectId === null || m.subjectId === subjectId));
  }

  private cooled(key: string): boolean {
    const until = this.p.cooldowns[key];
    return until === undefined || until <= this.today;
  }

  private cool(key: string, days: number): void {
    this.p.cooldowns[key] = addDays(this.today, days);
  }

  requestMeeting({ topic }: CommandMap['requestMeeting']): PeopleResult {
    if (topic !== 'coachCheckIn') return fail('invalidOption');
    const coach = this.careerCoach();
    if (!coach || coach.interim) return fail('noCoach');
    if (this.hasOpenMeeting('coachCheckIn')) return fail('meetingOpen');
    if (!this.cooled('coachMeeting')) return fail('tooSoon');
    const meeting = this.openMeeting('coachCheckIn', coach.id, null, 1);
    this.cool('coachMeeting', COACH_MEETING_COOLDOWN);
    return done([{ type: 'meetingOpened', meetingId: meeting.id }]);
  }

  private badRun(): boolean {
    const clubId = this.careerId;
    if (!clubId) return false;
    const last = this.host.playedFixtures(clubId).slice(-BAD_RUN_LOSSES);
    return last.length === BAD_RUN_LOSSES && last.every((f) => this.pointsFor(f, clubId) === 0);
  }

  private pointsFor(f: Fixture, clubId: string): number {
    if (!f.score) return 0;
    const [h, a] = f.score;
    const mine = f.homeId === clubId ? h : a;
    const theirs = f.homeId === clubId ? a : h;
    return mine > theirs ? 3 : mine === theirs ? 1 : 0;
  }

  chooseOption({ meetingId, option }: CommandMap['chooseOption']): PeopleResult {
    const m = this.p.meetings.find((x) => x.id === meetingId);
    if (!m) return fail('unknownMeeting');
    if (m.status !== 'open') return fail('meetingClosed');
    if (!isValidOption(m.topic, m.step, option)) return fail('invalidOption');
    if (m.topic === 'interview') return this.answerInterview(m, option);

    const coach = m.subjectId ? this.world.coaches[m.subjectId] : undefined;
    const resolution = resolveOption(m.topic, option, {
      director: this.director,
      temperament: coach?.temperament ?? 10,
      badRun: this.badRun(),
    });
    m.answers.push(option);
    m.status = 'done';
    m.effects = [];
    const events: DomainEvent[] = [{ type: 'meetingResolved', meetingId: m.id }];
    const reasonParams: MessageParams = { topic: { key: `meetings.${m.topic}.title` } };
    const player = this.world.players[(m.topic === 'playerMinutes' ? m.subjectId : m.playerId) ?? ''];
    const agentId = m.topic === 'agentThreat' ? m.subjectId : (player?.agentId ?? null);
    for (const e of resolution.effects) {
      if (e.target === 'morale') {
        if (player) player.morale = clamp(player.morale + e.delta, 0, 100);
        m.effects.push(e);
      } else if (e.target === 'agent') {
        if (agentId) {
          const before = this.agentRelation(agentId);
          this.shiftAgent(agentId, e.delta);
          m.effects.push({ target: 'agent', delta: this.agentRelation(agentId) - before });
        }
      } else if (e.target === 'publicRep') {
        m.effects.push({ target: 'publicRep', delta: this.host.shiftPublicRep(e.delta) });
      } else if (e.target !== 'interest') {
        const applied = shift(this.world.career, this.p, this.today, e.target, e.delta, 'meeting', reasonParams);
        m.effects.push({ target: e.target, delta: applied });
      }
    }
    m.outcome = 'done';
    switch (resolution.action) {
      case 'ultimatum':
        if (coach) this.p.ultimatum = { coachId: coach.id, matches: 0, points: 0 };
        m.outcome = 'ultimatum';
        break;
      case 'request': {
        const r = this.createRequest(true);
        if (r) events.push(this.postRequest(r));
        m.outcome = r ? 'requestCreated' : 'noNeeds';
        break;
      }
      case 'promise':
        if (player) this.p.promises.push({ playerId: player.id, until: addDays(this.today, PROMISE_DAYS), startsAt: player.stats.starts });
        m.outcome = 'promise';
        break;
      case 'listPlayer':
        if (player) {
          const listing = this.world.market.listings[player.id];
          this.host.market.setListing({ playerId: player.id, transfer: true, loan: listing?.loan ?? false });
        }
        m.outcome = 'listed';
        break;
      case 'openRenewal': {
        const r = player ? this.host.market.startNegotiation({ playerId: player.id, kind: 'renewal' }) : null;
        if (r?.ok) events.push(...r.events);
        m.outcome = r?.ok ? 'renewalOpened' : 'renewalFailed';
        break;
      }
      case null:
        break;
    }
    return done(events);
  }

  // ------------------------------------------------------------------ técnico

  fireCoach({ interim }: CommandMap['fireCoach']): PeopleResult {
    const clubId = this.careerId;
    const club = this.club(clubId);
    if (!clubId || !club) return fail('noCareer');
    const coach = this.careerCoach();
    if (!coach) return fail('noCoach');
    if (coach.interim) return fail('coachIsInterim');
    const assistant = this.staffIn(clubId, 'assistant');
    if (interim === 'assistant' && !assistant) return fail('noAssistant');

    const cost = coachReleaseCost(coach, this.today);
    this.host.treasury.debit(club.id, 'severance', cost);
    coach.clubId = null;
    coach.contract = null;
    for (const r of this.p.requests) if (isOpen(r) && r.coachId === coach.id) r.status = 'cancelled';
    this.p.ultimatum = null;

    const source =
      interim === 'assistant' && assistant
        ? assistant
        : { firstName: coach.firstName, lastName: coach.lastName, birthDate: coach.birthDate, nationality: coach.nationality };
    const id = this.nextId('ci');
    const youthName = interim === 'youth' ? this.youthCoachName() : null;
    const stand = interimCoach(id, youthName ?? source, interim, assistant?.level ?? 6, coach.formation, clubId);
    this.world.coaches[id] = stand;
    club.coachId = id;

    // Torcida e presidente avaliam a troca (GDD 5.3).
    const standing = this.host.standing(clubId);
    const goal = this.world.career.goal;
    const failing = standing !== null && goal !== null && standing.played >= 3 && standing.position > goal.position;
    const params = { coach: this.coachName(coach) };
    if (failing) {
      this.relation('president', 3, 'coachFiredBad', params);
      this.relation('fans', 4, 'coachFiredBad', params);
    } else {
      this.relation('president', -5, 'coachFiredGood', params);
      this.relation('fans', -4, 'coachFiredGood', params);
    }
    if (cost > 0) this.relation('board', -2, 'coachCompensation', { amount: { money: cost } });
    this.relation('dressingRoom', -2, 'coachFired', params);
    this.world.career.relations.coach = NEUTRAL;
    return done([{ type: 'coachChanged', clubId, coachId: id }]);
  }

  /** O técnico do sub-20 não existe no mundo ainda (base é Fase 6): ganha um nome agora. */
  private youthCoachName(): { firstName: string; lastName: string; birthDate: GameDate; nationality: string } {
    const rng = this.host.rng;
    const pool = NAME_POOLS['BRA'] as NamePool;
    return {
      firstName: rng.pick(pool.first),
      lastName: rng.pick(pool.last),
      birthDate: addDays(this.today, -(rng.int(35, 55) * 365)),
      nationality: 'BRA',
    };
  }

  startInterview({ coachId }: CommandMap['startInterview']): PeopleResult {
    const clubId = this.careerId;
    if (!clubId) return fail('noCareer');
    const current = this.careerCoach();
    if (current && !current.interim) return fail('coachInPlace');
    const coach = this.world.coaches[coachId];
    if (!coach || coach.interim || coach.clubId === clubId) return fail('unknownCoach');
    const old = this.p.interview;
    if (old) {
      const meeting = this.p.meetings.find((m) => m.id === old.meetingId);
      if (meeting && meeting.status === 'open') meeting.status = 'expired';
    }
    const meeting = this.openMeeting('interview', coach.id, null, INTERVIEW_DAYS);
    this.p.interview = { coachId, meetingId: meeting.id, fit: 0, accepted: null, demand: coachDemand(coach), until: addDays(this.today, INTERVIEW_DAYS) };
    return done([{ type: 'meetingOpened', meetingId: meeting.id }]);
  }

  private answerInterview(m: Meeting, option: string): PeopleResult {
    const interview = this.p.interview;
    const coach = m.subjectId ? this.world.coaches[m.subjectId] : undefined;
    const club = this.club(this.careerId);
    if (!interview || interview.meetingId !== m.id || !coach || !club) {
      m.status = 'expired';
      return fail('meetingClosed');
    }
    interview.fit += Math.round(interviewFit(coach, m.step, option) * skillFactor(this.director.relationships));
    m.answers.push(option);
    m.step += 1;
    if (m.step < INTERVIEW_STEPS.length) return done([{ type: 'meetingResolved', meetingId: m.id }]);
    const interest = interviewInterest(coach.reputation, club.reputation, interview.fit);
    interview.accepted = interest >= ACCEPT_INTEREST;
    interview.demand = roundWage(coachDemand(coach) * (interest >= 70 ? 0.95 : 1.05));
    interview.until = addDays(this.today, INTERVIEW_DAYS);
    m.status = 'done';
    m.effects = [{ target: 'interest', delta: interest }];
    m.outcome = interview.accepted ? 'accepted' : 'declined';
    return done([{ type: 'meetingResolved', meetingId: m.id }]);
  }

  hireCoach({ coachId, wageWeekly, years }: CommandMap['hireCoach']): PeopleResult {
    const clubId = this.careerId;
    const club = this.club(clubId);
    if (!clubId || !club) return fail('noCareer');
    const interview = this.p.interview;
    const coach = this.world.coaches[coachId];
    if (!coach || !interview || interview.coachId !== coachId || interview.accepted !== true || interview.until < this.today) {
      return fail('interviewRequired');
    }
    if (!Number.isInteger(years) || years < 1 || years > 3 || !Number.isInteger(wageWeekly) || wageWeekly <= 0) return fail('invalidTerms');
    if (wageWeekly < interview.demand * COACH_WAGE_FLOOR) return fail('wageTooLow');

    // Tirar de outro clube custa a multa; o clube de lá contrata um livre.
    const buyout = coachBuyout(coach);
    const oldClub = this.club(coach.clubId);
    if (oldClub && buyout > 0) {
      this.host.treasury.move(club.id, oldClub.id, buyout, 'severance', 'transfers');
      oldClub.coachId = null;
      this.aiHireCoach(oldClub);
    }
    const interimId = club.coachId;
    if (interimId && this.world.coaches[interimId]?.interim) delete this.world.coaches[interimId];
    coach.clubId = clubId;
    coach.contract = { wageWeekly: cents(wageWeekly), endDate: contractEndFor(this.today, years), releaseClause: null };
    club.coachId = coach.id;
    this.p.interview = null;

    const career = this.world.career;
    career.relations.coach = NEUTRAL;
    this.relation('coach', Math.round(interview.fit / 2), 'newCoach', { coach: this.coachName(coach) });
    const gap = coach.reputation - club.reputation;
    if (gap >= 5) {
      this.relation('fans', 3, 'bigCoach', { coach: this.coachName(coach) });
      this.relation('president', 2, 'bigCoach', { coach: this.coachName(coach) });
    } else if (gap <= -15) {
      this.relation('fans', -2, 'smallCoach', { coach: this.coachName(coach) });
    }
    this.p.cooldowns['coachRequests'] = addDays(this.today, NEW_JOB_GRACE);
    return done([{ type: 'coachChanged', clubId, coachId: coach.id }]);
  }

  /** Clube da IA contrata o melhor técnico livre que aceitaria ir para lá. */
  private aiHireCoach(club: Club): void {
    const free = Object.values(this.world.coaches).filter((c) => !c.clubId && !c.interim && c.reputation <= club.reputation + 10);
    const pool = free.length ? free : Object.values(this.world.coaches).filter((c) => !c.clubId && !c.interim);
    const best = pool.sort((a, b) => b.quality - a.quality || (a.id < b.id ? -1 : 1))[0];
    if (!best) return;
    best.clubId = club.id;
    best.contract = { wageWeekly: coachDemand(best), endDate: gameDate(toYmd(this.today).year + 1, 12, 31), releaseClause: null };
    club.coachId = best.id;
  }

  /** O técnico do clube vai embora (pedido de demissão): entra um interino. */
  private coachLeaves(coach: Coach, clubId: string): DomainEvent[] {
    const club = this.world.clubs[clubId] as Club;
    coach.clubId = null;
    coach.contract = null;
    for (const r of this.p.requests) if (isOpen(r) && r.coachId === coach.id) r.status = 'cancelled';
    this.p.ultimatum = null;
    const assistant = this.staffIn(clubId, 'assistant');
    const id = this.nextId('ci');
    const stand = interimCoach(id, assistant ?? this.youthCoachName(), assistant ? 'assistant' : 'youth', assistant?.level ?? 6, coach.formation, clubId);
    this.world.coaches[id] = stand;
    club.coachId = id;
    this.world.career.relations.coach = NEUTRAL;
    this.relation('president', -3, 'coachResigned', { coach: this.coachName(coach) });
    this.relation('fans', -2, 'coachResigned', { coach: this.coachName(coach) });
    return [
      this.post('coach', 'coachResigned', { coach: this.coachName(coach), interim: `${stand.firstName} ${stand.lastName}` }, {
        sender: this.coachName(coach),
        important: true,
        link: { kind: 'screen', id: 'coach' },
      }),
      { type: 'coachChanged', clubId, coachId: id },
    ];
  }

  // ---------------------------------------------------------------- pedidos

  respondRequest({ requestId, action }: CommandMap['respondRequest']): PeopleResult {
    const r = this.p.requests.find((x) => x.id === requestId);
    if (!r) return fail('unknownRequest');
    if (r.status !== 'open') return fail('requestClosed');
    if (action === 'accept') {
      r.status = 'accepted';
      this.relation('coach', TRUST.accepted, 'requestAccepted', this.requestParams(r));
    } else {
      r.status = 'refused';
      this.relation('coach', scaled(TRUST.refused, this.director.relationships), 'requestRefused', this.requestParams(r));
    }
    for (const m of this.p.messages) if (m.link?.kind === 'request' && m.link.id === r.id) m.read = true;
    return done([{ type: 'requestUpdated', requestId: r.id }]);
  }

  requestParams(r: CoachRequest): MessageParams {
    const p = r.playerId ? this.world.players[r.playerId] : undefined;
    return {
      position: { key: `positions.long.${r.position ?? 'CM'}` },
      player: p ? this.host.playerName(p) : '',
      role: { key: `staff.roles.${r.staffRole ?? 'assistant'}` },
      deadline: { date: r.deadline },
    };
  }

  private postRequest(r: CoachRequest): DomainEvent {
    const coach = this.world.coaches[r.coachId];
    return this.post('coach', `request.${r.kind}`, this.requestParams(r), {
      sender: coach ? this.coachName(coach) : null,
      important: true,
      link: { kind: 'request', id: r.id },
    });
  }

  /** O técnico pede algo, se houver o que pedir. `force` ignora o sorteio. */
  createRequest(force = false): CoachRequest | null {
    const clubId = this.careerId;
    const coach = this.careerCoach();
    if (!clubId || !coach || coach.interim) return null;
    if (this.p.requests.filter((r) => isOpen(r)).length >= MAX_OPEN_REQUESTS) return null;
    if (!force && !this.host.rng.chance(REQUEST_CHANCE)) return null;
    const squad = this.host.squadOf(clubId);
    const openKinds = new Set(this.p.requests.filter((r) => isOpen(r)).map((r) => r.kind));
    const options: CoachRequest[] = [];
    const base = { id: '', coachId: coach.id, createdOn: this.today, status: 'open' as const, position: null, minAbility: null, playerId: null, staffRole: null };

    if (!openKinds.has('staff')) {
      const role = (['assistant', 'fitnessCoach', 'physio'] as const).find((r) => (this.staffIn(clubId, r)?.level ?? 0) < REQUEST_STAFF_LEVEL - 2);
      if (role) options.push({ ...base, kind: 'staff', staffRole: role, deadline: addDays(this.today, STAFF_REQUEST_DAYS) });
    }
    const win = this.host.market.window();
    const nextClose = win.opensOn ? this.host.market.window(win.opensOn).closesOn : null;
    const deadline = marketDeadline(this.today, win, nextClose);
    if (!openKinds.has('signing')) {
      const role = this.host.market.neededRole(clubId);
      const top = [...squad].sort((a, b) => b.ability - a.ability).slice(0, 11);
      const avg = top.length ? top.reduce((s, p) => s + p.ability, 0) / top.length : 0;
      if (role) options.push({ ...base, kind: 'signing', position: role, minAbility: Math.round(avg * 0.95), deadline });
    }
    if (!openKinds.has('sale')) {
      const played = this.host.playedFixtures(clubId).length;
      const ranked = [...squad].filter((p) => !p.loan).sort((a, b) => b.ability - a.ability);
      const unused = ranked.slice(22).find((p) => played >= 6 && p.stats.starts === 0 && ageOn(p.birthDate, this.today) >= 24);
      if (unused) options.push({ ...base, kind: 'sale', playerId: unused.id, deadline });
    }
    if (!options.length) return null;
    const pick = this.host.rng.pick(options);
    const request: CoachRequest = { ...pick, id: this.nextId('q') };
    this.p.requests.push(request);
    if (this.p.requests.length > 80) this.p.requests.splice(0, this.p.requests.length - 80);
    return request;
  }

  private checkRequests(): DomainEvent[] {
    const clubId = this.careerId;
    if (!clubId) return [];
    const events: DomainEvent[] = [];
    const ctx = {
      careerClubId: clubId,
      players: this.world.players,
      transfers: this.world.market.transfers,
      staffInRole: (role: StaffRole) => this.staffIn(clubId, role),
    };
    for (const r of this.p.requests) {
      if (!isOpen(r)) continue;
      const coach = this.world.coaches[r.coachId];
      const params = this.requestParams(r);
      const promised = r.status === 'accepted';
      if (isFulfilled(r, ctx)) {
        r.status = 'fulfilled';
        this.relation('coach', promised ? TRUST.fulfilledPromised : TRUST.fulfilled, 'requestFulfilled', params);
        events.push(this.post('coach', `requestDone.${r.kind}`, params, { sender: coach ? this.coachName(coach) : null }));
      } else if (r.deadline < this.today) {
        r.status = 'failed';
        this.relation('coach', scaled(promised ? TRUST.failedPromised : TRUST.failed, this.director.relationships), 'requestFailed', params);
        events.push(this.post('coach', `requestFailed.${r.kind}`, params, { sender: coach ? this.coachName(coach) : null, important: true }));
      }
    }
    return events;
  }

  // ----------------------------------------------------------- funcionários

  hireStaff({ staffId, years }: CommandMap['hireStaff']): PeopleResult {
    const clubId = this.careerId;
    const club = this.club(clubId);
    if (!clubId || !club) return fail('noCareer');
    const s = this.world.staff[staffId];
    if (!s || s.clubId) return fail('unknownStaff');
    if (!Number.isInteger(years) || years < 1 || years > 3) return fail('invalidTerms');
    if (this.staffIn(clubId, s.role)) return fail('roleFilled');
    if (!staffWouldJoin(s, club.reputation)) return fail('staffRefused');
    s.clubId = clubId;
    s.contract = { wageWeekly: staffWage(s.level, s.reputation), endDate: contractEndFor(this.today, years), releaseClause: null };
    this.reindexStaff();
    return done([{ type: 'staffChanged', staffId }]);
  }

  fireStaff({ staffId }: CommandMap['fireStaff']): PeopleResult {
    const clubId = this.careerId;
    const club = this.club(clubId);
    if (!clubId || !club) return fail('noCareer');
    const s = this.world.staff[staffId];
    if (!s || s.clubId !== clubId) return fail('notOwnStaff');
    const cost = s.contract ? releaseCost(s.contract, this.today) : ZERO;
    this.host.treasury.debit(club.id, 'severance', cost);
    s.clubId = null;
    s.contract = null;
    this.reindexStaff();
    return done([{ type: 'staffChanged', staffId }]);
  }

  staffWageBill(clubId: string): Cents {
    let total = 0;
    for (const s of Object.values(this.world.staff)) if (s.clubId === clubId && s.contract) total += s.contract.wageWeekly;
    return cents(total);
  }

  // ------------------------------------------------------ eventos do mercado

  /**
   * Transforma o que aconteceu no mercado em mensagens e em reações.
   * `fromDay`: veio do avanço do tempo (não de uma ação do diretor agora).
   */
  onMarketEvents(events: readonly DomainEvent[], fromDay: boolean): DomainEvent[] {
    const clubId = this.careerId;
    if (!clubId) return [];
    const out: DomainEvent[] = [];
    for (const e of events) {
      switch (e.type) {
        case 'offerReceived': {
          const o = this.world.market.offers.find((x) => x.id === e.offerId);
          const p = o ? this.world.players[o.playerId] : undefined;
          if (!o || !p) break;
          out.push(
            this.post('market', 'offerReceived', { player: this.host.playerName(p), club: this.world.clubs[o.fromClubId]?.popularName ?? '', fee: { money: o.bid.fee } }, {
              important: true,
              link: { kind: 'offer', id: o.id },
            }),
          );
          break;
        }
        case 'scoutReport': {
          const p = this.world.players[e.playerId];
          if (!p) break;
          const scout = this.staffIn(clubId, 'headScout');
          out.push(
            this.post('staff', 'scoutReport', { player: this.host.playerName(p) }, {
              sender: scout ? `${scout.firstName} ${scout.lastName}` : null,
              important: true,
              link: { kind: 'player', id: p.id },
            }),
          );
          break;
        }
        case 'windowClosing':
          out.push(this.post('board', 'windowClosing', { date: { date: e.date } }, { important: true, link: { kind: 'screen', id: 'market' } }));
          break;
        case 'transferCompleted':
          if (e.involvesCareerClub) out.push(...this.onTransfer(e, fromDay));
          break;
        case 'negotiationUpdated': {
          const n = this.world.market.negotiations.find((x) => x.id === e.negotiationId);
          const p = n ? this.world.players[n.playerId] : undefined;
          if (!n || !p) break;
          const byPlayer = n.log[n.log.length - 1]?.actor === 'player';
          if (e.reaction === 'refused' || (e.reaction === 'brokenOff' && byPlayer)) this.shiftAgent(p.agentId, -3);
          if (e.reaction === 'signed' && n.kind === 'renewal') this.shiftAgent(p.agentId, 4);
          break;
        }
        default:
          break;
      }
    }
    return out;
  }

  private onTransfer(e: Extract<DomainEvent, { type: 'transferCompleted' }>, fromDay: boolean): DomainEvent[] {
    const clubId = this.careerId as string;
    const p = this.world.players[e.playerId];
    if (!p) return [];
    const name = this.host.playerName(p);
    const squad = this.host.squadOf(clubId);
    const rank = 1 + squad.filter((x) => x.id !== p.id && x.ability > p.ability).length;
    const other = this.world.clubs[(e.toClubId === clubId ? e.fromClubId : e.toClubId) ?? '']?.popularName ?? '';
    const out: DomainEvent[] = [];
    const link = { kind: 'player' as const, id: p.id };
    if (e.toClubId === clubId) {
      if (e.kind === 'loanReturn') {
        out.push(this.post('market', 'loanReturned', { player: name }, { important: fromDay, read: !fromDay, link }));
        return out;
      }
      out.push(this.post('market', 'signed', { player: name, club: other, fee: { money: e.fee } }, { important: fromDay, read: !fromDay, link }));
      if (rank <= 3) this.relation('fans', 3, 'bigSigning', { player: name });
      const club = this.world.clubs[clubId] as Club;
      if (e.fee > 0 && e.fee >= (club.finances.transferBudget + e.fee) * 0.4) this.relation('board', -2, 'bigSpend', { player: name, fee: { money: e.fee } });
      this.shiftAgent(p.agentId, 6);
      return out;
    }
    // Saídas.
    switch (e.kind) {
      case 'transfer': {
        out.push(this.post('market', 'sold', { player: name, club: other, fee: { money: e.fee } }, { important: fromDay, read: !fromDay, link }));
        if (rank <= 3) {
          this.relation('fans', -5, 'soldStar', { player: name });
          this.relation('dressingRoom', -2, 'soldStar', { player: name });
        }
        const coach = this.careerCoach();
        const played = this.host.playedFixtures(clubId).length;
        const regular = p.stats.starts >= 3 && p.stats.starts >= played * 0.5;
        const agreed = this.p.requests.some((r) => r.kind === 'sale' && r.playerId === p.id);
        if (coach && !coach.interim && regular && !agreed) this.relation('coach', -6, 'saleNotAgreed', { player: name });
        if (e.fee >= p.value * 1.2 && e.fee > 0) this.relation('board', 2, 'goodSale', { player: name, fee: { money: e.fee } });
        this.shiftAgent(p.agentId, 3);
        break;
      }
      case 'loan':
        out.push(this.post('market', 'loanedOut', { player: name, club: other }, { important: fromDay, read: !fromDay, link }));
        break;
      case 'released':
        this.relation('board', -1, 'releaseCost', { player: name });
        this.shiftAgent(p.agentId, -8);
        break;
      case 'expired':
        out.push(this.post('market', 'contractExpired', { player: name }, { important: fromDay, read: !fromDay, link }));
        break;
      default:
        break;
    }
    return out;
  }

  // ---------------------------------------------------------------- partidas

  /** Depois de cada jogo do clube do diretor. */
  afterCareerMatch(fixture: Fixture): DomainEvent[] {
    const clubId = this.careerId;
    if (!clubId || (fixture.homeId !== clubId && fixture.awayId !== clubId) || !fixture.score) return [];
    const events: DomainEvent[] = [];
    const club = this.world.clubs[clubId] as Club;
    const oppId = fixture.homeId === clubId ? fixture.awayId : fixture.homeId;
    const opp = this.world.clubs[oppId];
    const rival = club.rivals.includes(oppId);
    const pts = this.pointsFor(fixture, clubId);
    const params = { club: opp?.popularName ?? '' };
    if (pts === 3) {
      this.relation('president', 1, rival ? 'rivalWin' : 'win', params);
      this.relation('fans', rival ? 4 : 2, rival ? 'rivalWin' : 'win', params);
    } else if (pts === 0) {
      this.relation('president', -1, rival ? 'rivalLoss' : 'loss', params);
      this.relation('fans', rival ? -4 : -2, rival ? 'rivalLoss' : 'loss', params);
    }

    // "Cobrar resultado em 3 jogos".
    const u = this.p.ultimatum;
    const coach = this.careerCoach();
    if (u && coach && u.coachId === coach.id) {
      u.matches += 1;
      u.points += pts;
      if (u.matches >= ULTIMATUM_MATCHES) {
        const p = { coach: this.coachName(coach), points: u.points };
        if (u.points >= ULTIMATUM_POINTS) {
          this.relation('coach', 4, 'ultimatumMet', p);
          this.relation('president', 2, 'ultimatumMet', p);
          events.push(this.post('coach', 'ultimatumMet', p, { sender: this.coachName(coach) }));
        } else {
          this.relation('president', -4, 'ultimatumMissed', p);
          events.push(this.post('president', 'ultimatumMissed', p, { important: true, link: { kind: 'screen', id: 'coach' } }));
        }
        this.p.ultimatum = null;
      }
    } else if (u) {
      this.p.ultimatum = null;
    }

    // Sequência ruim: o técnico pede conversa.
    if (coach && !coach.interim && this.badRun() && this.cooled('coachPressure') && !this.hasOpenMeeting('coachPressure')) {
      const m = this.openMeeting('coachPressure', coach.id);
      this.cool('coachPressure', COACH_PRESSURE_COOLDOWN);
      events.push(this.post('coach', 'coachPressure', { coach: this.coachName(coach) }, { sender: this.coachName(coach), important: true, link: { kind: 'meeting', id: m.id } }));
    }

    events.push(...this.presidentCheck());
    if (!this.host.hasNextFixture(clubId)) events.push(...this.seasonReview());
    return events;
  }

  private presidentCheck(): DomainEvent[] {
    if (!this.careerId || this.world.career.relations.president >= PRESIDENT_WARNING) return [];
    if (!this.cooled('presidentReview') || this.hasOpenMeeting('presidentReview')) return [];
    const m = this.openMeeting('presidentReview', null);
    this.cool('presidentReview', PRESIDENT_REVIEW_COOLDOWN);
    return [this.post('president', 'presidentReview', {}, { important: true, link: { kind: 'meeting', id: m.id } })];
  }

  /** Avaliação da diretoria ao fim do campeonato. */
  private seasonReview(): DomainEvent[] {
    const clubId = this.careerId;
    const goal = this.world.career.goal;
    if (!clubId || !goal || this.p.reviewedSeason === this.world.season) return [];
    const standing = this.host.standing(clubId);
    if (!standing) return [];
    this.p.reviewedSeason = this.world.season;
    const params = { position: standing.position, target: goal.position };
    let key: string;
    if (standing.position <= goal.position) {
      key = 'seasonMet';
      this.relation('president', 10, 'seasonMet', params);
      this.relation('board', 6, 'seasonMet', params);
      this.relation('fans', 3, 'seasonMet', params);
    } else if (standing.position - goal.position <= 2) {
      key = 'seasonClose';
      this.relation('president', -4, 'seasonClose', params);
    } else {
      key = 'seasonMissed';
      this.relation('president', -12, 'seasonMissed', params);
      this.relation('board', -6, 'seasonMissed', params);
    }
    return [this.post('president', key, params, { important: true })];
  }

  // ------------------------------------------------------------------ o dia

  onDay(): DomainEvent[] {
    const events: DomainEvent[] = [];
    const today = this.today;
    const monday = weekday(today) === 1;
    if (monday) {
      this.psychologists();
      events.push(...this.aiCoachChanges());
    }
    if (!this.careerId) return events;

    events.push(...this.expireMeetings());
    const interview = this.p.interview;
    if (interview && interview.until < today) this.p.interview = null;
    events.push(...this.checkRequests());
    events.push(...this.checkPromises());

    if (monday) {
      this.weeklyRelations();
      events.push(...this.coachMood());
      const r = this.cooled('coachRequests') ? this.createRequest() : null;
      if (r) {
        events.push(this.postRequest(r));
        this.cool('coachRequests', 7);
      }
      events.push(...this.playerComplaints());
      events.push(...this.agentOffers());
      events.push(...this.presidentCheck());
      snapshotWeek(this.world.career, this.p, today);
    }
    if (toYmd(today).day === 1) events.push(...this.agentThreats());
    return events;
  }

  private expireMeetings(): DomainEvent[] {
    for (const m of this.p.meetings) {
      if (m.status !== 'open' || m.expiresOn >= this.today) continue;
      m.status = 'expired';
      const params = { topic: { key: `meetings.${m.topic}.title` } };
      const speaker = MEETING_SPEAKER[m.topic];
      // Reunião que o próprio diretor marcou (ou entrevista) não pesa se ficar sem resposta.
      if (m.topic === 'interview' || m.topic === 'coachCheckIn') continue;
      if (speaker === 'coach') this.relation('coach', -3, 'meetingIgnored', params);
      else if (speaker === 'president') this.relation('president', -4, 'meetingIgnored', params);
      else if (speaker === 'player') {
        const p = m.subjectId ? this.world.players[m.subjectId] : undefined;
        if (p) p.morale = clamp(p.morale - 5, 0, 100);
        this.relation('dressingRoom', -1, 'meetingIgnored', params);
      } else if (speaker === 'press') this.host.shiftPublicRep(-2);
      else this.shiftAgent(m.subjectId, -4);
    }
    return [];
  }

  private checkPromises(): DomainEvent[] {
    const due = this.p.promises.filter((x) => x.until <= this.today);
    if (!due.length) return [];
    this.p.promises = this.p.promises.filter((x) => x.until > this.today);
    const events: DomainEvent[] = [];
    for (const promise of due) {
      const p = this.world.players[promise.playerId];
      if (!p || p.clubId !== this.careerId) continue;
      const name = this.host.playerName(p);
      if (p.stats.starts - promise.startsAt >= PROMISE_STARTS) {
        p.morale = clamp(p.morale + 5, 0, 100);
        this.relation('dressingRoom', 1, 'promiseKept', { player: name });
      } else {
        p.morale = clamp(p.morale - 15, 0, 100);
        this.relation('dressingRoom', -3, 'promiseBroken', { player: name });
        events.push(this.post('player', 'promiseBroken', { player: name }, { sender: name, important: true, link: { kind: 'player', id: p.id } }));
      }
    }
    return events;
  }

  private weeklyRelations(): void {
    const clubId = this.careerId as string;
    const goal = this.world.career.goal;
    const standing = this.host.standing(clubId);
    if (goal && standing && standing.played >= 4) {
      const diff = goal.position - standing.position;
      const params = { position: standing.position, target: goal.position };
      const pres = clamp(Math.round(diff / 3), -2, 2);
      const board = clamp(Math.round(diff / 5), -1, 1);
      if (pres) this.relation('president', pres, pres > 0 ? 'tableAbove' : 'tableBelow', params);
      if (board) this.relation('board', board, board > 0 ? 'tableAbove' : 'tableBelow', params);
    }
    const squad = this.host.squadOf(clubId);
    if (squad.length) {
      const avg = squad.reduce((s, p) => s + p.morale, 0) / squad.length;
      const dr = this.world.career.relations.dressingRoom;
      const delta = clamp(Math.round((avg - dr) / 4), -3, 3);
      if (delta) this.relation('dressingRoom', delta, delta > 0 ? 'squadHappy' : 'squadUnhappy', { morale: Math.round(avg) });
    }
    const club = this.world.clubs[clubId] as Club;
    if (this.host.market.wageBill(clubId) > club.finances.wageBudgetWeekly) this.relation('board', -1, 'wageOverBudget', {});
  }

  /** Psicólogos: moral semanal de todo o elenco (todos os clubes). */
  private psychologists(): void {
    for (const club of Object.values(this.world.clubs)) {
      const delta = this.effects(club.id).weeklyMorale;
      if (!delta) continue;
      for (const p of this.host.squadOf(club.id)) p.morale = clamp(p.morale + delta, 0, 100);
    }
  }

  /** Técnico com pouca confiança reclama em público ou pede demissão. */
  private coachMood(): DomainEvent[] {
    const clubId = this.careerId as string;
    const coach = this.careerCoach();
    if (!coach || coach.interim) return [];
    const trust = this.world.career.relations.coach;
    if (trust < RESIGN_TRUST && this.host.rng.chance(RESIGN_CHANCE)) return this.coachLeaves(coach, clubId);
    if (trust < COMPLAIN_TRUST && this.cooled('pressComplaint')) {
      this.cool('pressComplaint', COMPLAIN_COOLDOWN);
      const params = { coach: this.coachName(coach) };
      this.relation('fans', -2, 'coachComplained', params);
      this.relation('president', -3, 'coachComplained', params);
      return [this.post('board', 'coachComplained', params, { important: true, link: { kind: 'screen', id: 'coach' } })];
    }
    return [];
  }

  /** Jogadores sem minutos reclamam com o diretor (GDD 8.2). */
  private playerComplaints(): DomainEvent[] {
    const clubId = this.careerId as string;
    const fixtures = this.host.playedFixtures(clubId).slice(-5);
    if (fixtures.length < 5) return [];
    const starters = new Set<string>();
    for (const f of fixtures) {
      const report = this.world.reports[f.id];
      if (!report) continue;
      const subsOn = new Set(report.subs.map((s) => s.onId));
      for (const line of f.homeId === clubId ? report.lineups.home : report.lineups.away) if (!subsOn.has(line.playerId)) starters.add(line.playerId);
    }
    const squad = this.host.squadOf(clubId);
    const ranked = [...squad].sort((a, b) => b.ability - a.ability);
    const candidates = ranked.filter((p, i) => {
      if (starters.has(p.id) || p.injury || p.loan) return false;
      if (ageOn(p.birthDate, this.today) < 20) return false;
      if (!this.cooled(`complaint:${p.id}`)) return false;
      if (this.hasOpenMeeting('playerMinutes', p.id)) return false;
      return i < 14 || (p.personality.ambition >= 15 && i < 18);
    });
    const p = candidates[0];
    if (!p || !this.cooled('complaints') || !this.host.rng.chance(COMPLAINT_CHANCE)) return [];
    this.cool(`complaint:${p.id}`, COMPLAINT_COOLDOWN);
    this.cool('complaints', SQUAD_COMPLAINT_GAP);
    p.morale = clamp(p.morale - 5, 0, 100);
    const m = this.openMeeting('playerMinutes', p.id, p.id);
    const name = this.host.playerName(p);
    return [this.post('player', 'playerMinutes', { player: name }, { sender: name, important: true, link: { kind: 'meeting', id: m.id } })];
  }

  /** Agentes com boa relação oferecem clientes (GDD 5.5). */
  private agentOffers(): DomainEvent[] {
    const clubId = this.careerId as string;
    if (!this.host.rng.chance(AGENT_OFFER_CHANCE)) return [];
    const squad = this.host.squadOf(clubId);
    const top = [...squad].sort((a, b) => b.ability - a.ability).slice(0, 16);
    const level = top.length ? top.reduce((s, p) => s + p.ability, 0) / top.length : 100;
    const clients = Object.values(this.world.players).filter((p) => {
      if (!p.agentId || p.clubId === clubId || p.loan || p.retired) return false;
      if (this.agentRelation(p.agentId) < 45) return false;
      if (p.ability < level - 8 || p.ability > level + 25) return false;
      return !p.clubId || (p.contract !== null && p.contract.endDate - this.today < 365);
    });
    if (!clients.length) return [];
    const p = this.host.rng.pick(clients.sort((a, b) => (a.id < b.id ? -1 : 1)));
    const agent = this.world.agents[p.agentId as string];
    if (!agent) return [];
    const agentName = `${agent.firstName} ${agent.lastName}`;
    return [
      this.post('agent', p.clubId ? 'agentOffer' : 'agentOfferFree', { player: this.host.playerName(p), agent: agentName, club: this.world.clubs[p.clubId ?? '']?.popularName ?? '' }, {
        sender: agentName,
        link: { kind: 'player', id: p.id },
      }),
    ];
  }

  /** Cliente com contrato no fim e sem renovação: o agente pressiona. */
  private agentThreats(): DomainEvent[] {
    const clubId = this.careerId as string;
    const expiring = this.host
      .squadOf(clubId)
      .filter(
        (p) =>
          p.agentId &&
          !p.loan &&
          p.contract &&
          p.contract.endDate - this.today <= 183 &&
          !this.host.market.openNegotiationFor(p.id) &&
          this.cooled(`agent:${p.id}`) &&
          !this.hasOpenMeeting('agentThreat', p.agentId),
      )
      .sort((a, b) => b.ability - a.ability);
    const p = expiring[0];
    if (!p || !p.agentId) return [];
    const agent = this.world.agents[p.agentId];
    if (!agent) return [];
    this.cool(`agent:${p.id}`, AGENT_THREAT_COOLDOWN);
    const m = this.openMeeting('agentThreat', agent.id, p.id);
    const agentName = `${agent.firstName} ${agent.lastName}`;
    return [this.post('agent', 'agentThreat', { player: this.host.playerName(p), agent: agentName }, { sender: agentName, important: true, link: { kind: 'meeting', id: m.id } })];
  }

  /** Clubes da IA que vão mal trocam de técnico (GDD 8.5). */
  private aiCoachChanges(): DomainEvent[] {
    const events: DomainEvent[] = [];
    for (const club of Object.values(this.world.clubs).sort((a, b) => (a.id < b.id ? -1 : 1))) {
      if (club.id === this.careerId) continue;
      const standing = this.host.standing(club.id);
      if (!standing || standing.played < AI_SACK_MIN_PLAYED || standing.position <= standing.teams - 4) continue;
      const last = this.host.playedFixtures(club.id).slice(-5);
      const points = last.reduce((s, f) => s + this.pointsFor(f, club.id), 0);
      if (points > 4 || !this.host.rng.chance(AI_SACK_CHANCE)) continue;
      const old = club.coachId ? this.world.coaches[club.coachId] : undefined;
      if (old) {
        if (old.interim) delete this.world.coaches[old.id];
        else {
          old.clubId = null;
          old.contract = null;
        }
      }
      club.coachId = null;
      this.aiHireCoach(club);
      const next = club.coachId ? this.world.coaches[club.coachId] : undefined;
      if (old && next && this.careerId) {
        events.push(this.post('market', 'coachSacked', { coach: this.coachName(old), club: club.popularName, next: this.coachName(next) }, { link: { kind: 'coach', id: old.id } }));
      }
    }
    return events;
  }

  /** Meta e relações coerentes em saves migrados no meio de uma carreira. */
  ensureGoal(): void {
    const clubId = this.careerId;
    if (clubId && !this.world.career.goal) this.world.career.goal = this.host.goalFor(clubId);
    if (clubId && !this.p.weekly.length) snapshotWeek(this.world.career, this.p, this.today);
  }

  /** Lista de opções da etapa atual de uma reunião. */
  optionsFor(m: Meeting): readonly string[] {
    return MEETING_OPTIONS[m.topic][m.step] ?? [];
  }

  /** Salários semanais de comissão e funcionários, para mostrar. */
  rolesOf(clubId: string): Map<StaffRole, Staff> {
    return this.staffIndex.get(clubId) ?? new Map();
  }

}
