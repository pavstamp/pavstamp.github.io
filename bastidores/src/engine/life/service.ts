import { addDays, gameDate, toYmd, weekday, type GameDate } from '../core/gameDate';
import { cents, type Cents } from '../core/money';
import type { Rng } from '../core/rng';
import type { CommandMap, DomainEvent, EngineErrorCode } from '../commands/types';
import { NAME_POOLS } from '../data/names';
import { MAX_SQUAD } from '../market/contracts';
import type { MarketService } from '../market/service';
import { expectedWeeklyWage } from '../market/valuation';
import type { Treasury } from '../finance/treasury';
import { ageOn } from '../people/ability';
import { realPlayer } from '../people/generate';
import type { PeopleService } from '../people/service';
import {
  FACILITY_KINDS,
  type ApprovalKind,
  type BoardGoal,
  type Club,
  type Facilities,
  type FacilityKind,
  type Fixture,
  type Journalist,
  type LifeState,
  type MessageParams,
  type NewsItem,
  type NewsKind,
  type Player,
  type PoliticsState,
  type RelationKey,
  type SocialPost,
  type Work,
  type WorkKind,
  type WorldState,
} from '../state/world';
import {
  academyStrength,
  generateIntake,
  growYouth,
  initialAcademy,
  POACH_CHANCE,
  PRO_AGE,
  PRO_YEARS,
  RELEASE_AGE,
  showcaseStage,
  WATCH_CHANCE,
  WATCH_POTENTIAL,
  youthFile,
} from './academy';
import { developWeek } from './development';
import {
  analysisFactor,
  attraction,
  comfortFactor,
  developmentFactor,
  injuryFactor,
  MAX_WORKS,
  quoteWork,
  type WorkQuote,
} from './facilities';
import {
  approvalChance,
  AUTONOMY_CUT,
  AUTONOMY_RESTORE,
  CAMPAIGN_DAYS,
  campaignCandidates,
  desiredGoalKinds,
  ELECTION_YEARS,
  electionDate,
  initialFans,
  initialPolitics,
  needsApproval,
  oppositionChance,
  PROTEST_GAP_DAYS,
  protestChance,
  situationTarget,
} from './politics';
import {
  ANNOUNCE_DAYS,
  announcementLikes,
  CENTS_PER_LIKE,
  FEED_LIMIT,
  generateJournalists,
  LEAK_PRICE_BUMP,
  leakChance,
  NEWS_LIMIT,
  publishesFalseRumor,
  RUMOR_CHANCE,
} from './press';

export type LifeResult = { readonly ok: true; readonly events: DomainEvent[] } | { readonly ok: false; readonly code: EngineErrorCode };

export interface LifeHost {
  readonly world: WorldState;
  readonly rng: Rng;
  readonly market: MarketService;
  readonly people: PeopleService;
  readonly treasury: Treasury;
  squadOf(clubId: string): readonly Player[];
  playedFixtures(clubId: string): readonly Fixture[];
  hasNextFixture(clubId: string): boolean;
  /** Fase mais avançada que o clube disputou numa copa e quantas fases ela tem. */
  cupProgress(clubId: string): { readonly reached: number; readonly rounds: number } | null;
  playerName(p: Player): string;
  reindex(): void;
}

/** Chegada da geração: 15/01 no Brasil, 01/07 na Europa; Copinha em 25/01. */
export const INTAKE_DATE = { BRA: [1, 15], EUR: [7, 1] } as const;
export const SHOWCASE_DATE = [1, 25] as const;
export const CRITIQUE_TRUST = 30;
const CRITIQUE_COOLDOWN = 21;
const CRISIS_COOLDOWN = 30;
const SIGNING_PRESS_COOLDOWN = 14;
const LOST_LIMIT = 30;

const fail = (code: EngineErrorCode): LifeResult => ({ ok: false, code });
const done = (events: DomainEvent[]): LifeResult => ({ ok: true, events });
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/**
 * O clube vivo (GDD 7): estrutura e obras, evolução dos jogadores, base,
 * política, torcida e imprensa. Os outros serviços perguntam aqui os
 * fatores da estrutura e as aprovações do conselho.
 */
export class LifeService {
  constructor(private readonly host: LifeHost) {}

  private get world(): WorldState {
    return this.host.world;
  }
  private get life(): LifeState {
    return this.host.world.life;
  }
  private get today(): GameDate {
    return this.host.world.date;
  }
  private get rng(): Rng {
    return this.host.rng;
  }
  private get careerId(): string | null {
    return this.world.career.clubId;
  }
  private careerClub(): Club | undefined {
    return this.careerId ? this.world.clubs[this.careerId] : undefined;
  }
  private nextId(prefix: string): string {
    this.life.seq += 1;
    return `${prefix}${this.life.seq}`;
  }
  private cooled(key: string): boolean {
    const until = this.life.cooldowns[key];
    return until === undefined || until <= this.today;
  }
  private cool(key: string, days: number): void {
    this.life.cooldowns[key] = addDays(this.today, days);
  }
  private relation(key: RelationKey, delta: number, reason: string, params: MessageParams = {}): void {
    this.host.people.react(key, delta, reason, params);
  }
  private setRelation(key: RelationKey, value: number, reason: string, params: MessageParams = {}): void {
    this.relation(key, value - this.world.career.relations[key], reason, params);
  }

  // ------------------------------------------------------------- estrutura

  facilitiesOf(clubId: string | null): Facilities | undefined {
    return clubId ? this.life.facilities[clubId] : undefined;
  }
  injuryFactor(clubId: string | null): number {
    return injuryFactor(this.facilitiesOf(clubId));
  }
  analysisFactor(clubId: string | null): number {
    return analysisFactor(this.facilitiesOf(clubId));
  }
  comfortFactor(clubId: string | null): number {
    return comfortFactor(this.facilitiesOf(clubId));
  }
  attraction(clubId: string | null): number {
    return attraction(this.facilitiesOf(clubId));
  }

  shiftPublicRep(delta: number): number {
    const press = this.life.press;
    const before = press.publicRep;
    press.publicRep = clamp(Math.round(before + delta), 0, 100);
    return press.publicRep - before;
  }

  /** Orçamento de uma obra no clube do diretor, com o motivo de não poder começar. */
  quote(kind: WorkKind): (WorkQuote & { readonly needsApproval: boolean; readonly blocked: EngineErrorCode | null }) | null {
    const club = this.careerClub();
    const f = this.facilitiesOf(club?.id ?? null);
    if (!club || !f) return null;
    const q = quoteWork(club, f, kind);
    if (!q) return null;
    const mine = this.life.works.filter((w) => w.clubId === club.id);
    const blocked: EngineErrorCode | null = mine.some((w) => w.kind === kind)
      ? 'workInProgress'
      : mine.length >= MAX_WORKS
        ? 'maxWorks'
        : null;
    const politics = this.life.politics;
    const needs = needsApproval('work', q.totalCost, {
      transferBudget: club.finances.transferBudget,
      balance: club.finances.balance,
      autonomyCut: politics?.autonomyCut ?? false,
    });
    return { ...q, needsApproval: needs, blocked };
  }

  startWork({ kind }: CommandMap['startWork']): LifeResult {
    const club = this.careerClub();
    if (!club) return fail('noCareer');
    const q = this.quote(kind);
    if (!q) return fail('maxLevel');
    if (q.blocked) return fail(q.blocked);
    const id = this.nextId('ob');
    const events: DomainEvent[] = [];
    if (q.needsApproval) {
      const r = this.approve('work', q.totalCost, `work:${kind}:${toYmd(this.today).year}`);
      events.push(...r.events);
      if (!r.approved) return { ok: false, code: 'boardRejected' };
    }
    const work: Work = {
      id,
      clubId: club.id,
      kind,
      startedOn: this.today,
      endsOn: addDays(this.today, Math.round(q.months * 30.4)),
      totalCost: q.totalCost,
      monthlyCost: cents(Math.floor(q.totalCost / q.months)),
      paidMonths: 0,
      months: q.months,
      seats: q.seats,
    };
    this.life.works.push(work);
    this.publish('works', 'workStarted', { club: club.popularName, work: { key: `facilities.kinds.${kind}` } }, { journalist: 'any' });
    if (kind === 'stadium' || kind === 'expansion') this.relation('fans', 2, 'workStarted', { work: { key: `facilities.kinds.${kind}` } });
    return done([...events, { type: 'workStarted', workId: id }]);
  }

  /** Dia 1: parcela de cada obra; obras que acabam sobem o nível. */
  private worksDay(): DomainEvent[] {
    const events: DomainEvent[] = [];
    const firstOfMonth = toYmd(this.today).day === 1;
    for (const w of [...this.life.works]) {
      if (firstOfMonth && w.paidMonths < w.months) {
        const last = w.paidMonths === w.months - 1;
        const amount = last ? cents(w.totalCost - w.monthlyCost * (w.months - 1)) : w.monthlyCost;
        this.host.treasury.debit(w.clubId, 'works', amount);
        w.paidMonths += 1;
      }
      if (w.endsOn > this.today) continue;
      // Termina: o que faltar pagar sai agora.
      while (w.paidMonths < w.months) {
        const last = w.paidMonths === w.months - 1;
        this.host.treasury.debit(w.clubId, 'works', last ? cents(w.totalCost - w.monthlyCost * (w.months - 1)) : w.monthlyCost);
        w.paidMonths += 1;
      }
      this.life.works.splice(this.life.works.indexOf(w), 1);
      const f = this.life.facilities[w.clubId];
      const club = this.world.clubs[w.clubId];
      if (!f || !club) continue;
      if (w.kind === 'expansion') club.stadium.capacity += w.seats;
      else f[w.kind] = Math.min(5, f[w.kind] + 1);
      if (w.clubId === this.careerId) {
        const params = { work: { key: `facilities.kinds.${w.kind}` }, level: w.kind === 'expansion' ? club.stadium.capacity : f[w.kind] };
        events.push(this.host.people.post('board', w.kind === 'expansion' ? 'expansionDone' : 'workDone', params, { link: { kind: 'screen', id: 'facilities' } }));
        this.relation('board', 2, 'workDone', params);
        if (w.kind === 'stadium' || w.kind === 'expansion') this.relation('fans', 3, 'workDone', params);
        this.publish('works', w.kind === 'expansion' ? 'expansionDone' : 'workDone', { club: club.popularName, ...params }, { journalist: 'any' });
        events.push({ type: 'workCompleted', workId: w.id });
      }
    }
    return events;
  }

  // ---------------------------------------------------------- conselho

  /** O conselho decide (ou já decidiu) um pedido; aprovações valem para a mesma negociação. */
  approve(kind: ApprovalKind, amount: Cents, ref: string | null): { approved: boolean; events: DomainEvent[] } {
    const club = this.careerClub();
    const politics = this.life.politics;
    if (!club || !politics) return { approved: true, events: [] };
    if (kind !== 'loan' && !needsApproval(kind, amount, { transferBudget: club.finances.transferBudget, balance: club.finances.balance, autonomyCut: politics.autonomyCut })) {
      return { approved: true, events: [] };
    }
    if (ref) {
      const same = politics.approvals.filter((a) => a.ref === ref);
      if (same.some((a) => a.approved && a.amount >= amount)) return { approved: true, events: [] };
      if (same.some((a) => !a.approved && a.amount <= amount)) return { approved: false, events: [] };
    }
    const chance = approvalChance(kind, {
      board: this.world.career.relations.board,
      situationPct: politics.situationPct,
      profile: politics.president.profile,
      balance: club.finances.balance,
    });
    const approved = this.rng.chance(chance);
    politics.approvals.push({ date: this.today, kind, amount, approved, ref });
    if (politics.approvals.length > 40) politics.approvals.splice(0, politics.approvals.length - 40);
    const params = { kind: { key: `board.approvalKinds.${kind}` }, amount: { money: amount } };
    const events: DomainEvent[] = [
      this.host.people.post('board', approved ? 'boardApproved' : 'boardRejected', params, { important: !approved, link: { kind: 'screen', id: 'board' } }),
      { type: 'boardDecision', kind, approved },
    ];
    if (!approved && politics.situationPct < 45) this.publish('politics', 'boardBlocked', params, { journalist: 'critical' });
    return { approved, events };
  }

  /** Limites atuais acima dos quais o conselho precisa aprovar. */
  thresholds(): { transfer: Cents; work: Cents } {
    const club = this.careerClub();
    const cut = this.life.politics?.autonomyCut ? 0.5 : 1;
    if (!club) return { transfer: cents(0), work: cents(0) };
    return {
      transfer: cents(Math.round(Math.max(50_000_000 * cut, club.finances.transferBudget * 0.4 * cut))),
      work: cents(Math.round(Math.max(100_000_000 * cut, Math.max(0, club.finances.balance) * 0.25 * cut))),
    };
  }

  // ---------------------------------------------------------- carreira

  /** Saves antigos (v6) com carreira em andamento ganham política, torcida e base. */
  ensureCareer(): void {
    const club = this.careerClub();
    if (club && !this.life.politics) this.setupClub(club);
  }

  onTakeJob(clubId: string): DomainEvent[] {
    const club = this.world.clubs[clubId];
    if (!club) return [];
    this.setupClub(club);
    const goals = this.life.politics?.goals ?? [];
    return [
      this.host.people.post(
        'board',
        'boardGoals',
        Object.fromEntries(goals.map((g, i) => [`goal${i + 1}`, { key: `board.goals.${g.kind}` }])),
        { link: { kind: 'screen', id: 'board' } },
      ),
    ];
  }

  /** Temporada nova: metas desejadas e expectativas da torcida renovadas. */
  newSeason(): void {
    const club = this.careerClub();
    if (!club) return;
    this.setGoals(club);
    this.setExpectations(club);
  }

  private setupClub(club: Club): void {
    const life = this.life;
    life.politics = initialPolitics(this.rng, club, this.today);
    life.fans = initialFans(this.rng, club);
    life.academy = { youths: [], intakeSeason: toYmd(this.today).year, showcase: null, promoted: [], lost: [] };
    life.academy.youths = initialAcademy(this.youthCtx(club));
    life.press.journalists = generateJournalists(this.rng, club.nation, () => this.nextId('j'));
    life.press.leaked = [];
    life.press.announced = [];
    this.setGoals(club);
    this.setExpectations(club);
  }

  private youthCtx(club: Club) {
    return {
      rng: this.rng,
      today: this.today,
      club,
      facilities: this.facilitiesOf(club.id),
      season: toYmd(this.today).year,
      nextId: () => this.nextId('yth'),
    };
  }

  private setGoals(club: Club): void {
    const politics = this.life.politics;
    if (!politics) return;
    const f = this.facilitiesOf(club.id);
    politics.goalSeason = this.world.season;
    politics.goals = desiredGoalKinds(this.rng, politics.president.profile).map((kind): BoardGoal => {
      switch (kind) {
        case 'revealYouth':
          return { kind, target: 2, baseline: 0, subjectId: null, status: 'open' };
        case 'cutWages':
          return { kind, target: 15, baseline: this.host.market.wageBill(club.id), subjectId: null, status: 'open' };
        case 'cupRun': {
          const cup = this.host.cupProgress(club.id);
          return { kind, target: cup ? Math.ceil(cup.rounds * 0.6) : 3, baseline: 0, subjectId: null, status: 'open' };
        }
        case 'positiveBalance':
          return { kind, target: 0, baseline: club.finances.balance, subjectId: null, status: 'open' };
        case 'upgradeFacility': {
          const options = (['medical', 'analysis', 'youth', 'training'] as const).filter((k) => (f?.[k] ?? 5) < 5);
          const subject: FacilityKind = options.length ? this.rng.pick(options) : 'stadium';
          const level = f?.[subject] ?? 3;
          return { kind, target: Math.min(5, level + 1), baseline: level, subjectId: subject, status: 'open' };
        }
      }
    });
  }

  private setExpectations(club: Club): void {
    const fans = this.life.fans;
    if (!fans) return;
    const squad = this.host.squadOf(club.id).filter((p) => !p.loan);
    const idol = [...squad].sort((a, b) => b.ability - a.ability || b.value - a.value)[0];
    fans.expectations = [
      ...(club.rivals[0] ? [{ kind: 'beatRival' as const, subjectId: club.rivals[0], status: 'open' as const }] : []),
      ...(idol ? [{ kind: 'keepIdol' as const, subjectId: idol.id, status: 'open' as const }] : []),
      { kind: 'useYouth', subjectId: null, status: 'open' },
    ];
  }

  /** Andamento de uma meta desejada, na unidade do alvo. */
  goalProgress(g: BoardGoal): number {
    const club = this.careerClub();
    if (!club) return 0;
    switch (g.kind) {
      case 'revealYouth':
        return this.life.academy.promoted.filter((x) => x.season === this.world.season).length;
      case 'cutWages': {
        const now = this.host.market.wageBill(club.id);
        return g.baseline > 0 ? Math.round(((g.baseline - now) / g.baseline) * 100) : 0;
      }
      case 'cupRun':
        return this.host.cupProgress(club.id)?.reached ?? 0;
      case 'positiveBalance':
        return club.finances.balance;
      case 'upgradeFacility':
        return this.facilitiesOf(club.id)?.[g.subjectId as FacilityKind] ?? 0;
    }
  }

  private goalMet(g: BoardGoal): boolean {
    const v = this.goalProgress(g);
    return g.kind === 'positiveBalance' ? v >= 0 : v >= g.target;
  }

  /** Fim do campeonato: metas desejadas e expectativas da torcida. */
  private seasonEnd(): DomainEvent[] {
    const politics = this.life.politics;
    const fans = this.life.fans;
    if (!politics || politics.goals.every((g) => g.status !== 'open')) return [];
    const events: DomainEvent[] = [];
    let met = 0;
    for (const g of politics.goals) {
      if (g.status !== 'open') continue;
      g.status = this.goalMet(g) ? 'met' : 'missed';
      const params = { goal: { key: `board.goals.${g.kind}` } };
      if (g.status === 'met') {
        met++;
        this.relation('board', 4, 'goalMet', params);
        this.relation('president', 3, 'goalMet', params);
      } else {
        this.relation('board', -4, 'goalMissed', params);
        this.relation('president', -2, 'goalMissed', params);
      }
    }
    events.push(this.host.people.post('board', 'goalsReview', { met, total: politics.goals.length }, { important: true, link: { kind: 'screen', id: 'board' } }));
    if (met === politics.goals.length) this.shiftPublicRep(3);
    for (const e of fans?.expectations ?? []) {
      if (e.status !== 'open') continue;
      if (e.kind === 'keepIdol') this.expectation(e, 'met');
      else this.expectation(e, 'broken');
    }
    return events;
  }

  private expectation(e: NonNullable<LifeState['fans']>['expectations'][number], status: 'met' | 'broken'): void {
    if (e.status !== 'open') return;
    e.status = status;
    const params = { expectation: { key: `fans.expectations.${e.kind}` } };
    if (status === 'met') this.relation('fans', 5, 'expectationMet', params);
    else this.relation('fans', e.kind === 'keepIdol' ? -12 : -8, 'expectationBroken', params);
  }

  // ---------------------------------------------------------------- o dia

  onDay(): DomainEvent[] {
    const events: DomainEvent[] = [...this.worksDay()];
    const today = this.today;
    const { month, day } = toYmd(today);
    if (weekday(today) === 1) this.developmentWeek();
    const club = this.careerClub();
    if (!club) return events;
    if (day === 1) events.push(...this.academyMonth(club));
    const intake = club.nation === 'BRA' ? INTAKE_DATE.BRA : INTAKE_DATE.EUR;
    if (month === intake[0] && day === intake[1]) events.push(...this.intake(club));
    if (club.nation === 'BRA' && month === SHOWCASE_DATE[0] && day === SHOWCASE_DATE[1]) events.push(...this.showcase(club));
    if (weekday(today) === 1) events.push(...this.politicsWeek(club), ...this.fansWeek(club), ...this.pressWeek(club));
    events.push(...this.electionDay(club));
    return events;
  }

  /** Treino da semana para todos os jogadores do mundo. */
  private developmentWeek(): void {
    const today = this.today;
    const factors = new Map<string, { training: number; youthFocus: number; played: number }>();
    const factorOf = (clubId: string) => {
      let f = factors.get(clubId);
      if (!f) {
        const club = this.world.clubs[clubId];
        const coach = club?.coachId ? this.world.coaches[club.coachId] : undefined;
        f = { training: developmentFactor(this.facilitiesOf(clubId)), youthFocus: coach?.youthFocus ?? 10, played: this.host.playedFixtures(clubId).length };
        factors.set(clubId, f);
      }
      return f;
    };
    for (const p of Object.values(this.world.players)) {
      if (p.retired) continue;
      const age = ageOn(p.birthDate, today);
      const f = p.clubId ? factorOf(p.clubId) : { training: 0.7, youthFocus: 10, played: 0 };
      const playtime = f.played > 0 ? p.stats.minutes / (f.played * 90) : 0.5;
      developWeek(this.rng, p, { age, training: f.training, youthFocus: f.youthFocus, playtime });
    }
  }

  private academyMonth(club: Club): DomainEvent[] {
    const academy = this.life.academy;
    const events: DomainEvent[] = [];
    const factor = 0.7 + 0.15 * ((this.facilitiesOf(club.id)?.youth ?? 3) - 1);
    const released: string[] = [];
    for (const y of [...academy.youths]) {
      growYouth(this.rng, y, this.today, factor);
      const age = ageOn(y.birthDate, this.today);
      if (age >= RELEASE_AGE) {
        academy.youths.splice(academy.youths.indexOf(y), 1);
        released.push(`${y.firstName} ${y.lastName}`);
        continue;
      }
      if (club.nation !== 'BRA' || age > 18 || y.potential < WATCH_POTENTIAL) continue;
      if (!y.watchedBy && this.rng.chance(WATCH_CHANCE * (y.highlight ? 2 : 1))) {
        const suitor = this.europeanSuitor();
        if (suitor) {
          y.watchedBy = suitor.id;
          events.push(this.host.people.post('staff', 'youthWatched', { player: `${y.firstName} ${y.lastName}`, club: suitor.popularName }, { important: true, link: { kind: 'screen', id: 'youth' } }));
          this.publish('academy', 'youthWatched', { player: `${y.firstName} ${y.lastName}`, club: suitor.popularName }, { journalist: 'any', truth: true });
        }
      } else if (y.watchedBy && age >= PRO_AGE - 1 && this.rng.chance(POACH_CHANCE)) {
        const suitor = this.world.clubs[y.watchedBy];
        academy.youths.splice(academy.youths.indexOf(y), 1);
        const name = `${y.firstName} ${y.lastName}`;
        academy.lost.push({ name, clubId: y.watchedBy, date: this.today });
        if (academy.lost.length > LOST_LIMIT) academy.lost.splice(0, academy.lost.length - LOST_LIMIT);
        const params = { player: name, club: suitor?.popularName ?? '' };
        events.push(this.host.people.post('staff', 'youthLost', params, { important: true, link: { kind: 'screen', id: 'youth' } }));
        this.relation('fans', -3, 'youthLost', params);
        this.relation('board', -2, 'youthLost', params);
        this.publish('academy', 'youthLost', params, { journalist: 'critical' });
      }
    }
    if (released.length) events.push(this.host.people.post('staff', 'youthReleased', { count: released.length, names: released.join(', ') }, { link: { kind: 'screen', id: 'youth' } }));
    return events;
  }

  private europeanSuitor(): Club | undefined {
    const options = Object.values(this.world.clubs).filter((c) => c.nation !== 'BRA' && c.reputation >= 70);
    return options.length ? this.rng.pick(options.sort((a, b) => (a.id < b.id ? -1 : 1))) : undefined;
  }

  private intake(club: Club): DomainEvent[] {
    const academy = this.life.academy;
    const year = toYmd(this.today).year;
    if (academy.intakeSeason === year) return [];
    academy.intakeSeason = year;
    const fresh = generateIntake({ ...this.youthCtx(club), season: year });
    academy.youths.push(...fresh);
    const best = [...fresh].sort((a, b) => b.potential - a.potential)[0];
    this.publish('academy', 'intake', { club: club.popularName, count: fresh.length }, { journalist: 'friendly' });
    return [
      this.host.people.post('staff', 'youthIntake', { count: fresh.length, best: best ? `${best.firstName} ${best.lastName}` : '' }, { important: true, link: { kind: 'screen', id: 'youth' } }),
    ];
  }

  /** Copinha: vitrine da base em janeiro, com resultado simulado. */
  private showcase(club: Club): DomainEvent[] {
    const academy = this.life.academy;
    const year = toYmd(this.today).year;
    if (academy.showcase?.season === year || academy.youths.length < 11) return [];
    const stage = showcaseStage(this.rng, academyStrength(academy.youths));
    academy.showcase = { season: year, stage };
    for (const y of academy.youths) y.highlight = false;
    const stars = [...academy.youths].sort((a, b) => b.ability - a.ability).slice(0, stage >= 5 ? 3 : 2);
    for (const y of stars) y.highlight = true;
    const params = { stage: { key: `youth.stages.${stage}` }, player: stars[0] ? `${stars[0].firstName} ${stars[0].lastName}` : '' };
    if (stage >= 5) this.relation('fans', stage === 7 ? 4 : 2, 'showcase', params);
    this.publish('academy', 'showcase', { club: club.popularName, ...params }, { journalist: 'any' });
    return [this.host.people.post('staff', 'showcase', params, { important: stage >= 6, link: { kind: 'screen', id: 'youth' } })];
  }

  promoteYouth({ youthId }: CommandMap['promoteYouth']): LifeResult {
    const club = this.careerClub();
    if (!club) return fail('noCareer');
    const academy = this.life.academy;
    const y = academy.youths.find((x) => x.id === youthId);
    if (!y) return fail('unknownYouth');
    if (ageOn(y.birthDate, this.today) < PRO_AGE) return fail('tooYoung');
    if (this.host.squadOf(club.id).length >= MAX_SQUAD) return fail('squadFull');
    const { year } = toYmd(this.today);
    const end = club.nation === 'BRA' ? gameDate(year + PRO_YEARS, 12, 31) : gameDate(year + PRO_YEARS, 6, 30);
    const player = realPlayer(
      { rng: this.rng, today: this.today, clubId: club.id, clubReputation: club.reputation, nextId: () => y.id, nation: club.nation },
      youthFile(y, club.id, end),
      0,
    );
    player.personality.professionalism = y.professionalism;
    if (player.contract) player.contract.wageWeekly = cents(Math.max(50_000, Math.round((expectedWeeklyWage(player.ability, club.reputation) * 0.6) / 5_000) * 5_000));
    this.world.players[player.id] = player;
    academy.youths.splice(academy.youths.indexOf(y), 1);
    academy.promoted.push({ playerId: player.id, date: this.today, season: this.world.season });
    this.host.reindex();
    const name = this.host.playerName(player);
    this.post('player', name, 'promoted', { club: club.popularName });
    this.publish('academy', 'promoted', { club: club.popularName, player: name }, { journalist: 'friendly', playerId: player.id });
    this.relation('fans', 1, 'youthPromoted', { player: name });
    return done([{ type: 'youthPromoted', playerId: player.id }]);
  }

  releaseYouth({ youthId }: CommandMap['releaseYouth']): LifeResult {
    const academy = this.life.academy;
    const i = academy.youths.findIndex((x) => x.id === youthId);
    if (i < 0) return fail('unknownYouth');
    academy.youths.splice(i, 1);
    return done([]);
  }

  // ------------------------------------------------------------- política

  private politicsWeek(club: Club): DomainEvent[] {
    const politics = this.life.politics;
    if (!politics) return [];
    const events: DomainEvent[] = [];
    const rel = this.world.career.relations;
    politics.situationPct = clamp(Math.round(politics.situationPct + (situationTarget(rel.fans, rel.board) - politics.situationPct) * 0.15), 5, 95);
    if (!politics.autonomyCut && rel.president < AUTONOMY_CUT) {
      politics.autonomyCut = true;
      events.push(this.host.people.post('president', 'autonomyCut', {}, { important: true, link: { kind: 'screen', id: 'board' } }));
      this.publish('critique', 'autonomyCut', { club: club.popularName }, { journalist: 'critical' });
    } else if (politics.autonomyCut && rel.president >= AUTONOMY_RESTORE) {
      politics.autonomyCut = false;
      events.push(this.host.people.post('president', 'autonomyRestored', {}, { link: { kind: 'screen', id: 'board' } }));
    }
    if (rel.president < CRITIQUE_TRUST && this.cooled('critique')) {
      this.cool('critique', CRITIQUE_COOLDOWN);
      this.publish('critique', 'directorWobbles', { club: club.popularName }, { journalist: 'critical' });
      this.shiftPublicRep(-1);
    }
    return events;
  }

  private electionDay(club: Club): DomainEvent[] {
    const politics = this.life.politics;
    if (!politics?.nextElection) return [];
    if (!politics.campaign && this.today >= addDays(politics.nextElection, -CAMPAIGN_DAYS)) {
      politics.campaign = { candidates: campaignCandidates(this.rng, politics, club.nation, () => this.nextId('cand')), supported: null };
      const [inc, opp] = politics.campaign.candidates;
      const params = { date: { date: politics.nextElection }, incumbent: inc ? `${inc.firstName} ${inc.lastName}` : '', opposition: opp ? `${opp.firstName} ${opp.lastName}` : '' };
      this.publish('politics', 'campaign', { club: club.popularName, ...params }, { journalist: 'any' });
      return [this.host.people.post('board', 'campaignOpen', params, { important: true, link: { kind: 'screen', id: 'board' } })];
    }
    if (!politics.campaign || this.today < politics.nextElection) return [];
    return this.holdElection(club, politics);
  }

  private holdElection(club: Club, politics: PoliticsState): DomainEvent[] {
    const campaign = politics.campaign;
    if (!campaign) return [];
    const rel = this.world.career.relations;
    const incumbent = campaign.candidates.find((c) => c.incumbent);
    const opposition = campaign.candidates.find((c) => !c.incumbent);
    const oppWins = this.rng.chance(oppositionChance(politics.situationPct, rel.fans, rel.president));
    const winner = oppWins ? opposition : incumbent;
    const backed = campaign.candidates.find((c) => c.id === campaign.supported) ?? null;
    const params = { winner: winner ? `${winner.firstName} ${winner.lastName}` : '' };
    let key = oppWins ? 'electionLost' : 'electionWon';
    if (oppWins && winner) {
      politics.president = { firstName: winner.firstName, lastName: winner.lastName, profile: winner.profile, since: this.today };
      politics.situationPct = this.rng.int(55, 66);
      politics.autonomyCut = false;
      if (backed && !backed.incumbent) this.setRelation('president', 75, 'electionBacked', params);
      else if (backed?.incumbent) {
        // Apoiou quem perdeu: o novo presidente pode trocar o diretor.
        if (this.rng.chance(0.6)) {
          key = 'electionFired';
          this.setRelation('president', 0, 'electionOpposed', params);
        } else this.setRelation('president', 20, 'electionOpposed', params);
      } else if (rel.board < 35 && this.rng.chance(0.35)) {
        key = 'electionFired';
        this.setRelation('president', 0, 'electionNew', params);
      } else this.setRelation('president', 45, 'electionNew', params);
    } else {
      politics.situationPct = clamp(Math.max(politics.situationPct, 52) + this.rng.int(0, 8), 5, 95);
      if (backed && !backed.incumbent) this.relation('president', -20, 'electionOpposed', params);
      else if (backed?.incumbent) this.relation('president', 8, 'electionBacked', params);
    }
    politics.campaign = null;
    politics.nextElection = electionDate(club.nation, toYmd(this.today).year + ELECTION_YEARS);
    this.publish('politics', oppWins ? 'oppositionWins' : 'incumbentWins', { club: club.popularName, ...params }, { journalist: 'any' });
    return [this.host.people.post('president', key, params, { important: true, link: { kind: 'screen', id: 'board' } }), { type: 'electionHeld', incumbentWon: !oppWins }];
  }

  supportCandidate({ candidateId }: CommandMap['supportCandidate']): LifeResult {
    const campaign = this.life.politics?.campaign;
    if (!campaign) return fail('noCampaign');
    if (campaign.supported !== null) return fail('alreadyDecided');
    if (candidateId === null) return done([]);
    const c = campaign.candidates.find((x) => x.id === candidateId);
    if (!c) return fail('unknownCandidate');
    campaign.supported = c.id;
    const params = { candidate: `${c.firstName} ${c.lastName}` };
    if (c.incumbent) {
      this.relation('president', 5, 'electionSupport', params);
      this.relation('board', -1, 'electionSupport', params);
    } else {
      this.relation('president', -10, 'electionSupport', params);
      this.relation('fans', 1, 'electionSupport', params);
    }
    this.publish('politics', 'directorSupports', { ...params, club: this.careerClub()?.popularName ?? '' }, { journalist: 'any' });
    return done([]);
  }

  // --------------------------------------------------------------- torcida

  private fansWeek(club: Club): DomainEvent[] {
    const fans = this.life.fans;
    if (!fans) return [];
    const mood = this.world.career.relations.fans;
    const gapOk = !fans.lastProtest || fans.lastProtest <= addDays(this.today, -PROTEST_GAP_DAYS);
    if (!gapOk || !this.rng.chance(protestChance(mood, fans.groups.organized))) return [];
    fans.lastProtest = this.today;
    const political = club.model === 'association' ? 2 : 1;
    this.relation('president', -3, 'fanProtest');
    this.relation('board', -2 * political, 'fanProtest');
    this.relation('dressingRoom', -1, 'fanProtest');
    this.shiftPublicRep(-2);
    this.publish('protest', 'protest', { club: club.popularName }, { journalist: 'any' });
    this.feed('fan', 'protest', { club: club.popularName }, 3);
    return [this.host.people.post('board', 'fanProtest', {}, { important: true, link: { kind: 'screen', id: 'fans' } })];
  }

  // --------------------------------------------------------------- imprensa

  private journalist(pick: 'any' | 'friendly' | 'critical'): Journalist | null {
    const list = this.life.press.journalists;
    if (!list.length) return null;
    const tone = pick === 'any' ? list : list.filter((j) => j.tone === pick || j.tone === 'neutral');
    return this.rng.pick(tone.length ? tone : list);
  }

  private publish(
    kind: NewsKind,
    key: string,
    params: MessageParams,
    opts: { journalist?: 'any' | 'friendly' | 'critical' | Journalist | null; truth?: boolean | null; playerId?: string | null } = {},
  ): NewsItem {
    const j = typeof opts.journalist === 'string' ? this.journalist(opts.journalist) : (opts.journalist ?? null);
    const item: NewsItem = {
      id: this.nextId('n'),
      date: this.today,
      kind,
      journalistId: j?.id ?? null,
      key,
      params,
      truth: opts.truth ?? null,
      playerId: opts.playerId ?? null,
    };
    const news = this.life.press.news;
    news.push(item);
    if (news.length > NEWS_LIMIT) news.splice(0, news.length - NEWS_LIMIT);
    return item;
  }

  private post(author: SocialPost['author'], name: string, key: string, params: MessageParams, likes?: number): void {
    const club = this.careerClub();
    const base = Math.max(5, Math.round((club?.fanBaseThousands ?? 100) * this.rng.range(0.05, 0.4)));
    const feed = this.life.press.feed;
    feed.push({ id: this.nextId('s'), date: this.today, author, name, key, params, likes: likes ?? base });
    if (feed.length > FEED_LIMIT) feed.splice(0, feed.length - FEED_LIMIT);
  }

  /** Reações de torcedores com nomes do país do clube. */
  private feed(author: SocialPost['author'], key: string, params: MessageParams, count: number): void {
    const club = this.careerClub();
    const pool = NAME_POOLS[club?.nation ?? 'BRA'] ?? NAME_POOLS['BRA']!;
    for (let i = 0; i < count; i++) {
      const variant = this.rng.int(1, 3);
      this.post(author, `${this.rng.pick(pool.first)} ${this.rng.pick(pool.last)}`, `${key}.${variant}`, params);
    }
  }

  private pressWeek(club: Club): DomainEvent[] {
    const events: DomainEvent[] = [];
    const press = this.life.press;
    // Vazamentos: negociações abertas que chegam aos jornais; o vendedor sobe o preço.
    for (const n of this.world.market.negotiations) {
      if (n.stage === 'closed' || !n.sellerId || press.leaked.includes(n.id) || (n.kind !== 'transfer' && n.kind !== 'loan')) continue;
      if (!this.rng.chance(leakChance(this.world.career.director.communication))) continue;
      press.leaked.push(n.id);
      if (press.leaked.length > 60) press.leaked.splice(0, press.leaked.length - 60);
      n.hidden.askFee = cents(Math.round(n.hidden.askFee * LEAK_PRICE_BUMP));
      n.hidden.minFee = cents(Math.round(n.hidden.minFee * LEAK_PRICE_BUMP));
      const p = this.world.players[n.playerId];
      const seller = this.world.clubs[n.sellerId];
      const params = { player: p ? this.host.playerName(p) : '', club: club.popularName, seller: seller?.popularName ?? '' };
      this.publish('leak', 'leak', params, { journalist: 'any', truth: true, playerId: n.playerId });
      this.feed('fan', 'leak', params, 2);
      this.shiftPublicRep(-1);
      events.push(this.host.people.post('staff', 'negotiationLeaked', params, { important: true, link: { kind: 'negotiation', id: n.id } }));
    }
    if (this.rng.chance(RUMOR_CHANCE)) this.rumor(club);
    return events;
  }

  /** Rumor da semana: alvo do clube ou jogador do clube cobiçado. Pode ser falso. */
  private rumor(club: Club): void {
    const j = this.journalist('any');
    if (!j) return;
    if (this.rng.chance(0.5)) {
      const league = Object.values(this.world.competitions).find((c) => c.type === 'league' && c.clubIds.includes(club.id));
      const squad = this.host.squadOf(club.id);
      const bar = squad.length ? [...squad].sort((a, b) => b.ability - a.ability)[Math.min(5, squad.length - 1)]!.ability : 100;
      const shortlisted = this.world.market.shortlist.map((id) => this.world.players[id]).filter((p): p is Player => !!p && p.clubId !== club.id);
      const truth = shortlisted.length > 0 && this.rng.chance(0.6);
      let target: Player | undefined;
      if (truth) target = this.rng.pick(shortlisted);
      else {
        const pool = (league?.clubIds ?? []).filter((id) => id !== club.id).flatMap((id) => this.host.squadOf(id)).filter((p) => p.ability >= bar - 5);
        if (!pool.length || !publishesFalseRumor(this.rng, j)) return;
        target = this.rng.pick(pool);
      }
      if (!target) return;
      const params = { player: this.host.playerName(target), club: club.popularName, from: this.world.clubs[target.clubId ?? '']?.popularName ?? '' };
      this.publish('rumor', 'linked', params, { journalist: j, truth, playerId: target.id });
      this.feed('fan', 'rumor', params, 1);
      return;
    }
    const mine = [...this.host.squadOf(club.id)].filter((p) => !p.loan).sort((a, b) => b.value - a.value).slice(0, 8);
    if (!mine.length) return;
    const offers = this.world.market.offers.filter((o) => o.status === 'pending');
    const wanted = offers.length && this.rng.chance(0.7) ? this.world.players[this.rng.pick(offers).playerId] : undefined;
    const truth = wanted !== undefined;
    if (!truth && !publishesFalseRumor(this.rng, j)) return;
    const p = wanted ?? this.rng.pick(mine);
    const suitors = Object.values(this.world.clubs).filter((c) => c.id !== club.id && c.reputation >= club.reputation);
    const suitor = truth ? this.world.clubs[offers.find((o) => o.playerId === p.id)?.fromClubId ?? ''] : suitors.length ? this.rng.pick(suitors) : undefined;
    if (!suitor) return;
    const params = { player: this.host.playerName(p), club: club.popularName, suitor: suitor.popularName };
    this.publish('rumor', 'wanted', params, { journalist: j, truth, playerId: p.id });
    this.feed('fan', 'wanted', params, 1);
  }

  /** Reações do mercado: contratações, vendas, ídolos e o fim da janela. */
  onMarketEvents(events: readonly DomainEvent[]): DomainEvent[] {
    const club = this.careerClub();
    if (!club) return [];
    const out: DomainEvent[] = [];
    for (const e of events) {
      if (e.type === 'windowClosing') {
        out.push(...this.host.people.openPressConference('pressWindow', null));
        continue;
      }
      if (e.type !== 'transferCompleted' || !e.involvesCareerClub) continue;
      const p = this.world.players[e.playerId];
      if (!p) continue;
      const name = this.host.playerName(p);
      if (e.toClubId === club.id && e.kind !== 'loanReturn') {
        const from = this.world.clubs[e.fromClubId ?? '']?.popularName ?? '';
        this.publish('signing', 'signing', { player: name, club: club.popularName, from, fee: { money: e.fee } }, { journalist: 'any', playerId: p.id });
        this.feed('fan', 'signing', { player: name }, 2);
        const squad = [...this.host.squadOf(club.id)].sort((a, b) => b.ability - a.ability);
        const top = squad[Math.min(5, squad.length - 1)]?.ability ?? 0;
        if (p.ability >= top) {
          this.relation('fans', 2, 'bigSigning', { player: name });
          if (this.cooled('pressSigning')) {
            this.cool('pressSigning', SIGNING_PRESS_COOLDOWN);
            out.push(...this.host.people.openPressConference('pressSigning', p.id));
          }
        }
      } else if (e.fromClubId === club.id && (e.kind === 'transfer' || e.kind === 'free' || e.kind === 'released' || e.kind === 'expired')) {
        const to = this.world.clubs[e.toClubId ?? '']?.popularName ?? '';
        this.publish('sale', e.kind === 'transfer' ? 'sale' : 'departure', { player: name, club: club.popularName, to, fee: { money: e.fee } }, { journalist: 'any', playerId: p.id });
        const idol = this.life.fans?.expectations.find((x) => x.kind === 'keepIdol' && x.subjectId === p.id);
        if (idol) {
          this.expectation(idol, 'broken');
          this.feed('fan', 'idolSold', { player: name }, 3);
          this.publish('critique', 'idolSold', { player: name, club: club.popularName }, { journalist: 'critical', playerId: p.id });
        }
      }
    }
    return out;
  }

  /** Depois de cada jogo do clube: notícia, redes, rival, base e crise. */
  afterCareerMatch(fixture: Fixture): DomainEvent[] {
    const club = this.careerClub();
    if (!club || !fixture.score || (fixture.homeId !== club.id && fixture.awayId !== club.id)) return [];
    const events: DomainEvent[] = [];
    const home = fixture.homeId === club.id;
    const [h, a] = fixture.score;
    const mine = home ? h : a;
    const theirs = home ? a : h;
    const oppId = home ? fixture.awayId : fixture.homeId;
    const opp = this.world.clubs[oppId];
    const result = mine > theirs ? 'win' : mine < theirs ? 'loss' : 'draw';
    const params = { club: club.popularName, opponent: opp?.popularName ?? '', score: `${mine}-${theirs}` };
    this.publish('match', result, params, { journalist: result === 'loss' ? 'critical' : 'any' });
    this.feed('fan', `match.${result}`, params, 2);
    const fans = this.life.fans;
    if (fans && result === 'win') {
      const rival = fans.expectations.find((e) => e.kind === 'beatRival' && e.subjectId === oppId);
      if (rival) this.expectation(rival, 'met');
    }
    const youth = fans?.expectations.find((e) => e.kind === 'useYouth' && e.status === 'open');
    if (youth && this.life.academy.promoted.some((x) => (this.world.players[x.playerId]?.stats.apps ?? 0) > 0)) this.expectation(youth, 'met');
    const last = this.host.playedFixtures(club.id).slice(-3);
    const losses = last.filter((f) => {
      const [x, y] = f.score ?? [0, 0];
      return f.homeId === club.id ? x < y : y < x;
    }).length;
    if (last.length === 3 && losses === 3 && this.cooled('pressCrisis')) {
      this.cool('pressCrisis', CRISIS_COOLDOWN);
      events.push(...this.host.people.openPressConference('pressCrisis', null));
    }
    if (!this.host.hasNextFixture(club.id)) events.push(...this.seasonEnd());
    return events;
  }

  /** Contratações recentes que ainda podem ser anunciadas. */
  announceable(): Player[] {
    const club = this.careerClub();
    if (!club) return [];
    const since = addDays(this.today, -ANNOUNCE_DAYS);
    const ids = new Set(
      this.world.market.transfers
        .filter((t) => t.toClubId === club.id && t.date >= since && (t.kind === 'transfer' || t.kind === 'loan' || t.kind === 'free'))
        .map((t) => t.playerId),
    );
    return [...ids]
      .filter((id) => !this.life.press.announced.includes(id))
      .map((id) => this.world.players[id])
      .filter((p): p is Player => !!p && p.clubId === club.id);
  }

  announceSigning({ playerId }: CommandMap['announceSigning']): LifeResult {
    const club = this.careerClub();
    if (!club) return fail('noCareer');
    const p = this.announceable().find((x) => x.id === playerId);
    if (!p) return fail('notAnnounceable');
    const press = this.life.press;
    press.announced.push(p.id);
    if (press.announced.length > 60) press.announced.splice(0, press.announced.length - 60);
    const likes = announcementLikes(this.rng, club.fanBaseThousands, p.ability, press.publicRep);
    const income = cents(likes * CENTS_PER_LIKE);
    this.host.treasury.credit(club.id, 'merchandising', income);
    const name = this.host.playerName(p);
    this.post('club', club.popularName, 'hereWeGoClub', { player: name }, likes);
    this.feed('fan', 'hereWeGo', { player: name }, 2);
    this.relation('fans', clamp(Math.round((p.ability - 90) / 25), 1, 4), 'announcement', { player: name });
    this.shiftPublicRep(1);
    return done([{ type: 'announced', playerId: p.id, likes, income }]);
  }

  /** Para as telas: fases da Copinha e data da próxima geração. */
  nextIntake(): GameDate {
    const club = this.careerClub();
    const [m, d] = club?.nation === 'BRA' ? INTAKE_DATE.BRA : INTAKE_DATE.EUR;
    const { year } = toYmd(this.today);
    const thisYear = gameDate(year, m, d);
    return thisYear > this.today && this.life.academy.intakeSeason !== year ? thisYear : gameDate(year + 1, m, d);
  }

  nextShowcase(): GameDate | null {
    const club = this.careerClub();
    if (club?.nation !== 'BRA') return null;
    const { year } = toYmd(this.today);
    const thisYear = gameDate(year, SHOWCASE_DATE[0], SHOWCASE_DATE[1]);
    return thisYear > this.today ? thisYear : gameDate(year + 1, SHOWCASE_DATE[0], SHOWCASE_DATE[1]);
  }

  facilityKinds(): readonly FacilityKind[] {
    return FACILITY_KINDS;
  }
}
