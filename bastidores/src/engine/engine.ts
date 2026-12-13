import { addDays, type GameDate } from './core/gameDate';
import { ZERO, cents, type Cents } from './core/money';
import { Rng } from './core/rng';
import type {
  CalendarDay,
  ClubOption,
  ClubRef,
  Command,
  CommandResult,
  CompetitionView,
  CompetitionRef,
  DifficultyKey,
  DomainEvent,
  EngineErrorCode,
  ExpectationKey,
  FixtureView,
  MatchView,
  NextMatch,
  PlayerView,
  QueryMap,
  QueryParams,
  QueryType,
  SearchHit,
  ShellSummary,
  SquadRow,
  SquadView,
} from './commands/types';
import { computeStandings, goalDifference } from './competition/standings';
import { advanceCup, cupChampion, roundKey, shootout, winnerOf } from './competition/cup';
import { ageOn } from './people/ability';
import { simulateMatch } from './sim/match';
import type { Club, Competition, Fixture, MatchReport, Player, WorldState } from './state/world';
import { loadGameData, type GameData } from './world/data';
import { MarketService, type MarketResult } from './market/service';
import { MarketViews } from './market/views';
import { PRECONTRACT_DAYS } from './market/contracts';
import { PeopleService, type PeopleResult } from './people/service';
import { PeopleViews } from './people/views';
import { goalPosition } from './people/relations';
import { FinanceService, type FinanceResult } from './finance/service';
import { FinanceViews } from './finance/views';
import { Treasury } from './finance/treasury';
import { SALE_BUDGET_SHARE } from './market/service';
import { LifeService, type LifeResult } from './life/service';
import { LifeViews } from './life/views';
import { SeasonService, type RolloverResult } from './season/service';
import { CareerService, type CareerResult } from './career/service';
import { CareerViews } from './career/views';
import { directorWage } from './career/director';
import { CONTRACT_YEARS } from './career/service';

export { createWorld, DEFAULT_START, type NewWorldOptions } from './world/create';

export const MAX_ADVANCE_DAYS = 366;
/** Três amarelos acumulados = um jogo de suspensão. */
export const YELLOWS_FOR_SUSPENSION = 3;
const SEARCH_LIMIT = 8;
/** Eventos do mercado que fazem o Continuar parar. */
const ATTENTION = new Set<DomainEvent['type']>(['offerReceived', 'scoutReport', 'transferCompleted', 'jobOffered', 'seasonStarted']);
/** Sem clube, o Continuar anda no máximo uma semana. */
const UNEMPLOYED_STEP_DAYS = 7;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Nível em estrelas (0,5 a 5) a partir da habilidade (1 a 200). */
export function starsFor(ability: number): number {
  return clamp(Math.round(((ability - 75) / 20) * 2) / 2, 0.5, 5);
}

export function playerName(p: Pick<Player, 'firstName' | 'lastName' | 'knownAs'>): string {
  return p.knownAs ?? `${p.firstName} ${p.lastName}`;
}

function normalize(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/**
 * Motor do jogo. TypeScript puro: não conhece React, DOM, IndexedDB nem o
 * Worker. Recebe comandos, muda o estado e devolve eventos.
 */
export class Engine {
  private world: WorldState;
  private rng: Rng;
  private readonly data: GameData;
  private squads = new Map<string, Player[]>();
  private loanedOut = new Map<string, Player[]>();
  /** Caches por competição, zerados a cada jogo disputado. */
  private standingsCache = new Map<string, ReturnType<typeof computeStandings>>();
  private byClubCache: Map<string, Fixture[]> | null = null;
  private leagueByClub: Map<string, Competition> | null = null;
  private readonly market: MarketService;
  private readonly marketViews: MarketViews;
  private readonly people: PeopleService;
  private readonly peopleViews: PeopleViews;
  private readonly treasury: Treasury;
  private readonly finance: FinanceService;
  private readonly financeViews: FinanceViews;
  private readonly life: LifeService;
  private readonly lifeViews: LifeViews;
  private readonly season: SeasonService;
  private readonly career: CareerService;
  private readonly careerViews: CareerViews;

  constructor(world: WorldState, data: GameData = loadGameData(world.dataset ?? 'fictional')) {
    this.world = structuredClone(world);
    this.rng = new Rng(this.world.rng);
    this.data = data;
    this.reindex();
    const engine = this;
    this.treasury = new Treasury({
      get world() {
        return engine.world;
      },
    });
    this.market = new MarketService({
      get world() {
        return engine.world;
      },
      get rng() {
        return engine.rng;
      },
      get calendar() {
        return engine.calendarTemplate();
      },
      squadOf: (clubId) => this.squads.get(clubId) ?? [],
      reindex: () => this.reindex(),
      loanedOutOf: (clubId) => this.loanedOut.get(clubId) ?? [],
      people: {
        agentInterest: (p) => this.people.agentInterest(p) + this.life.attraction(this.world.career.clubId),
        agentCommission: (p, fee, wage) => this.people.agentCommission(p, fee, wage),
        missionDays: () => this.people.effects(this.world.career.clubId).missionDays,
        matchKnowledge: () => this.people.effects(this.world.career.clubId).matchKnowledge * this.life.analysisFactor(this.world.career.clubId),
      },
      treasury: this.treasury,
      payInstallment: (i) => this.finance.payInstallment(i),
      canRegister: (clubId) => this.finance.canRegister(clubId),
      approve: (kind, amount, ref) => this.life.approve(kind, amount, ref).approved,
    });
    this.marketViews = new MarketViews({
      get world() {
        return engine.world;
      },
      market: this.market,
      clubRef: (id) => this.clubRef(id),
      playerName,
      starsFor,
      squadOf: (clubId) => this.squads.get(clubId) ?? [],
      agentOf: (p) => this.peopleViews.agentOf(p),
      missionDays: () => this.people.effects(this.world.career.clubId).missionDays,
    });
    this.people = new PeopleService({
      get world() {
        return engine.world;
      },
      get rng() {
        return engine.rng;
      },
      market: this.market,
      squadOf: (clubId) => this.squads.get(clubId) ?? [],
      playedFixtures: (clubId) => this.playedFixtures(clubId),
      standing: (clubId) => this.standing(clubId),
      goalFor: (clubId) => this.goalFor(clubId),
      hasNextFixture: (clubId) => this.nextLeagueFixture(clubId) !== null,
      playerName,
      treasury: this.treasury,
      shiftPublicRep: (delta) => this.life.shiftPublicRep(delta),
    });
    this.finance = new FinanceService({
      get world() {
        return engine.world;
      },
      get rng() {
        return engine.rng;
      },
      data: this.data,
      treasury: this.treasury,
      squadOf: (clubId) => this.squads.get(clubId) ?? [],
      playerWageBill: (clubId) => this.market.wageBill(clubId),
      staffWageBill: (clubId) => this.people.staffWageBill(clubId),
      positionOf: (clubId) => this.positionOf(clubId),
      teamsIn: (clubId) => this.leagueOf(clubId)?.clubIds.length ?? Object.keys(this.world.clubs).length,
      hasNextFixture: (clubId) => this.nextLeagueFixture(clubId) !== null,
      tierOf: (clubId) => this.leagueOf(clubId)?.tier ?? 1,
      hasPlayed: (clubId) => this.playedFixtures(clubId).length > 0,
      form: (clubId) => this.form(clubId),
      starsOf: (p) => starsFor(p.ability),
      react: (key, delta, reason, params) => this.people.react(key, delta, reason, params),
      post: (from, key, params, opts) => this.people.post(from, key, params, opts),
      crowdFactor: (clubId) => this.life.comfortFactor(clubId),
      approve: (kind, amount, ref) => this.life.approve(kind, amount, ref).approved,
    });
    this.life = new LifeService({
      get world() {
        return engine.world;
      },
      get rng() {
        return engine.rng;
      },
      market: this.market,
      people: this.people,
      treasury: this.treasury,
      squadOf: (clubId) => this.squads.get(clubId) ?? [],
      playedFixtures: (clubId) => this.playedFixtures(clubId),
      hasNextFixture: (clubId) => this.nextLeagueFixture(clubId) !== null,
      cupProgress: (clubId) => this.cupProgress(clubId),
      playerName,
      reindex: () => this.reindex(),
    });
    this.lifeViews = new LifeViews({
      get world() {
        return engine.world;
      },
      life: this.life,
      clubRef: (id) => this.clubRef(id),
      fixtureView: (f) => this.fixtureView(f),
      playerName,
      starsFor,
      squadSize: (clubId) => this.squads.get(clubId)?.length ?? 0,
      standingPosition: (clubId) => (this.playedFixtures(clubId).length > 0 ? (this.standing(clubId)?.position ?? null) : null),
    });
    this.financeViews = new FinanceViews({
      get world() {
        return engine.world;
      },
      finance: this.finance,
      clubRef: (id) => this.clubRef(id),
      upcoming: (clubId) => this.world.fixtures.filter((f) => !f.score && (f.homeId === clubId || f.awayId === clubId)),
      saleSharePct: Math.round(SALE_BUDGET_SHARE * 100),
    });
    this.peopleViews = new PeopleViews({
      get world() {
        return engine.world;
      },
      people: this.people,
      clubRef: (id) => this.clubRef(id),
      playerName,
      starsRange: (p) => this.marketViews.starsRange(p, this.market.knowledgeOf(p), 'ability'),
      nextFixture: (clubId) => this.nextFixture(clubId),
      wageBill: (clubId) => this.market.wageBill(clubId),
    });
    this.season = new SeasonService({
      get world() {
        return engine.world;
      },
      get rng() {
        return engine.rng;
      },
      data: this.data,
      squadOf: (clubId) => this.squads.get(clubId) ?? [],
      neededRole: (clubId) => this.market.neededRole(clubId),
      invalidate: () => this.invalidate(),
    });
    this.career = new CareerService({
      get world() {
        return engine.world;
      },
      get rng() {
        return engine.rng;
      },
      post: (from, key, params, opts) => this.people.post(from, key, params, opts),
      react: (key, delta, reason, params) => this.people.react(key, delta, reason, params),
      shiftPublicRep: (delta) => this.life.shiftPublicRep(delta),
      join: (clubId) => this.join(clubId),
      vacate: () => this.people.vacate(),
      leagueOf: (clubId) => this.leagueOf(clubId) ?? null,
      expectedShare: (clubId) => {
        const league = this.leagueOf(clubId);
        const n = league?.clubIds.length ?? 20;
        return (this.reputationRank(clubId) - 1) / Math.max(1, n);
      },
    });
    this.careerViews = new CareerViews({
      get world() {
        return engine.world;
      },
      career: this.career,
      clubRef: (id) => this.clubRef(id),
      leagueOf: (clubId) => this.leagueOf(clubId) ?? null,
      competitionName: (id) => this.world.competitions[id]?.name ?? id,
    });
    this.people.ensureGoal();
    this.life.ensureCareer();
  }

  /** Índices e caches recalculados (elencos, ligas, tabelas). */
  private invalidate(): void {
    this.standingsCache.clear();
    this.byClubCache = null;
    this.leagueByClub = null;
    this.reindex();
  }

  /** Modelo de calendário da liga do clube (ou da primeira liga). */
  private calendarTemplate() {
    const clubId = this.world.career.clubId;
    const compId = (clubId ? this.leagueOf(clubId)?.id : undefined) ?? this.defaultCompetitionId();
    const file = compId ? this.data.competitions.find((f) => f.id === compId) : undefined;
    return file ? this.data.calendars[file.calendarId] : undefined;
  }

  /** Cópia do estado atual, pronta para o save. */
  snapshot(): WorldState {
    this.world.rng = [...this.rng.state] as [number, number, number, number];
    return structuredClone(this.world);
  }

  get date(): GameDate {
    return this.world.date;
  }

  execute(command: Command): CommandResult {
    switch (command.type) {
      case 'advanceDays':
        if (!Number.isInteger(command.days) || command.days < 1 || command.days > MAX_ADVANCE_DAYS) return fail('invalidDays');
        return this.advance({ until: addDays(this.world.date, command.days), stopOnMatch: false });
      case 'advanceTo': {
        const days = command.date - this.world.date;
        if (!Number.isInteger(days) || days < 1 || days > MAX_ADVANCE_DAYS) return fail('invalidDate');
        return this.advance({ until: command.date, stopOnMatch: false });
      }
      case 'continue': {
        const clubId = this.world.career.clubId;
        // Sem clube: anda até uma novidade ou uma semana.
        if (!clubId) return this.advance({ until: addDays(this.world.date, UNEMPLOYED_STEP_DAYS), stopOnMatch: true });
        // Fora de temporada: anda até a temporada nova (ou uma novidade).
        return this.advance({ until: addDays(this.world.date, MAX_ADVANCE_DAYS), stopOnMatch: true });
      }
      case 'takeJob':
        return this.takeJob(command.clubId);
      case 'setShortlist':
        return marketResult(this.market.setShortlist(command));
      case 'setListing':
        return this.careerOnly(() => this.market.setListing(command));
      case 'startNegotiation':
        return this.careerOnly(() => this.market.startNegotiation(command));
      case 'submitBid':
        return this.careerOnly(() => this.market.submitBid(command));
      case 'acceptCounter':
        return this.careerOnly(() => this.market.acceptCounter(command));
      case 'submitTerms':
        return this.careerOnly(() => this.market.submitTerms(command));
      case 'withdrawNegotiation':
        return this.careerOnly(() => this.market.withdrawNegotiation(command));
      case 'respondOffer':
        return this.careerOnly(() => this.market.respondOffer(command));
      case 'releasePlayer':
        return this.careerOnly(() => this.market.releasePlayer(command));
      case 'scoutPlayer':
        return this.careerOnly(() => this.market.scoutPlayer(command));
      case 'markRead':
        return this.personal(() => this.people.markRead(command));
      case 'requestMeeting':
        return this.personal(() => this.people.requestMeeting(command));
      case 'chooseOption':
        return this.personal(() => this.people.chooseOption(command));
      case 'respondRequest':
        return this.personal(() => this.people.respondRequest(command));
      case 'fireCoach':
        return this.personal(() => this.people.fireCoach(command));
      case 'startInterview':
        return this.personal(() => this.people.startInterview(command));
      case 'hireCoach':
        return this.personal(() => this.people.hireCoach(command));
      case 'hireStaff':
        return this.personal(() => this.people.hireStaff(command));
      case 'fireStaff':
        return this.personal(() => this.people.fireStaff(command));
      case 'setPrices':
        return this.money(() => this.finance.setPrices(command));
      case 'reallocateBudget':
        return this.money(() => this.finance.reallocateBudget(command));
      case 'takeLoan':
        return this.money(() => this.finance.takeLoan(command));
      case 'repayLoan':
        return this.money(() => this.finance.repayLoan(command));
      case 'advanceRevenue':
        return this.money(() => this.finance.advanceRevenue(command));
      case 'acceptSponsor':
        return this.money(() => this.finance.acceptSponsor(command));
      case 'counterSponsor':
        return this.money(() => this.finance.counterSponsor(command));
      case 'rejectSponsor':
        return this.money(() => this.finance.rejectSponsor(command));
      case 'startWork':
        return this.club(() => this.life.startWork(command));
      case 'promoteYouth':
        return this.club(() => this.life.promoteYouth(command));
      case 'releaseYouth':
        return this.club(() => this.life.releaseYouth(command));
      case 'supportCandidate':
        return this.club(() => this.life.supportCandidate(command));
      case 'announceSigning':
        return this.club(() => this.life.announceSigning(command));
      case 'applyJob':
        return this.careerCmd(() => this.career.applyJob(command));
      case 'answerInterview':
        return this.careerCmd(() => this.career.answerInterview(command));
      case 'withdrawApplication':
        return this.careerCmd(() => this.career.withdrawApplication(command));
      case 'respondJobOffer':
        return this.careerCmd(() => this.career.respondJobOffer(command));
      case 'resign':
        return this.careerCmd(() => this.career.resign());
      case 'startCourse':
        return this.careerCmd(() => this.career.startCourse(command));
    }
  }

  /** Comando de mercado: as pessoas reagem ao que aconteceu. */
  private careerOnly(run: () => MarketResult): CommandResult {
    if (!this.world.career.clubId) return fail('noCareer');
    const r = run();
    if (!r.ok) return fail(r.code);
    const events = [...r.events, ...this.people.onMarketEvents(r.events, false), ...this.life.onMarketEvents(r.events)];
    events.push(...this.career.onEvents(events), ...this.checkFired());
    return { ok: true, events };
  }

  /** Comando da carreira do diretor: vale com ou sem clube. */
  private careerCmd(run: () => CareerResult): CommandResult {
    const r = run();
    if (!r.ok) return fail(r.code);
    return { ok: true, events: [...r.events, ...this.checkFired()] };
  }

  /** Demissão pelo presidente: o currículo registra a saída. */
  private checkFired(): DomainEvent[] {
    const events = this.people.checkFired();
    for (const e of [...events]) if (e.type === 'directorFired') events.push(...this.career.onLeft(e.clubId, 'fired'));
    return events;
  }

  /** Comando do clube vivo (obras, base, eleição, anúncios). */
  private club(run: () => LifeResult): CommandResult {
    if (!this.world.career.clubId) return fail('noCareer');
    const r = run();
    if (!r.ok) return fail(r.code);
    return { ok: true, events: [...r.events, ...this.career.onEvents(r.events), ...this.checkFired()] };
  }

  /** Comando de pessoas (reuniões, técnico, funcionários). */
  private personal(run: () => PeopleResult): CommandResult {
    if (!this.world.career.clubId) return fail('noCareer');
    const r = run();
    if (!r.ok) return fail(r.code);
    const events = [...r.events, ...this.people.onMarketEvents(r.events, false)];
    events.push(...this.career.onEvents(events), ...this.checkFired());
    return { ok: true, events };
  }

  /** Comando de finanças (preços, empréstimos, patrocínios). */
  private money(run: () => FinanceResult): CommandResult {
    if (!this.world.career.clubId) return fail('noCareer');
    const r = run();
    if (!r.ok) return fail(r.code);
    return { ok: true, events: [...r.events, ...this.career.onEvents(r.events), ...this.checkFired()] };
  }

  query<K extends QueryType>(type: K, params?: QueryParams<K>): QueryMap[K]['result'] {
    const p = (params ?? {}) as Record<string, unknown>;
    const handlers: { [Q in QueryType]: () => QueryMap[Q]['result'] } = {
      summary: () => this.summary(),
      clubOptions: () => this.clubOptions(),
      squad: () => this.squadView((p['clubId'] as string | undefined) ?? this.world.career.clubId),
      player: () => this.playerView(p['playerId'] as string),
      competition: () => this.competitionView(p['competitionId'] as string | undefined),
      competitions: () => this.competitionList(),
      fixtures: () => this.fixtureList(p['competitionId'] as string | undefined, p['clubId'] as string | undefined),
      match: () => this.matchView(p['fixtureId'] as string),
      calendar: () => this.calendar(p['from'] as GameDate, p['to'] as GameDate),
      search: () => this.search(String(p['text'] ?? '')),
      marketStatus: () => this.marketViews.status(),
      marketSearch: () => this.marketViews.search(p as QueryParams<'marketSearch'>),
      shortlist: () => this.marketViews.shortlist(),
      negotiations: () => this.marketViews.negotiations(),
      negotiation: () => this.marketViews.negotiation(String(p['negotiationId'] ?? '')),
      offers: () => this.marketViews.offers(),
      contracts: () => this.marketViews.contracts(),
      transfers: () => this.marketViews.transfers(p['clubId'] as string | undefined, p['limit'] as number | undefined),
      scouting: () => this.marketViews.scouting(),
      inbox: () => this.peopleViews.inbox(),
      meeting: () => this.peopleViews.meeting(String(p['meetingId'] ?? '')),
      relations: () => this.peopleViews.relations(),
      coachOverview: () => this.peopleViews.coachOverview(),
      coachCandidates: () => this.peopleViews.coachCandidates(),
      staff: () => this.peopleViews.staff(),
      staffCandidates: () => this.peopleViews.staffCandidates(p['role'] as never),
      agent: () => this.peopleViews.agent(String(p['agentId'] ?? '')),
      financeOverview: () => this.financeViews.overview(),
      sponsors: () => this.financeViews.sponsors(),
      loanQuote: () => this.financeViews.loanQuote(Number(p['amount'] ?? 0) as Cents, Number(p['months'] ?? 0)),
      news: () => this.lifeViews.news(p['limit'] as number | undefined),
      academy: () => this.lifeViews.academy(),
      facilities: () => this.lifeViews.facilities(),
      board: () => this.lifeViews.board(),
      fans: () => this.lifeViews.fans(),
      profile: () => this.careerViews.profile(),
      jobs: () => this.careerViews.jobs(),
    };
    const handler = handlers[type];
    if (!handler) throw new Error(`unknown query ${String(type)}`);
    return handler() as QueryMap[K]['result'];
  }

  // ---------------------------------------------------------------- avanço

  private advance({ until, stopOnMatch }: { until: GameDate; stopOnMatch: boolean }): CommandResult {
    const from = this.world.date;
    const events: DomainEvent[] = [];
    const careerClub = this.world.career.clubId;
    while (this.world.date < until) {
      this.world.date = addDays(this.world.date, 1);
      this.world.career.daysPlayed += 1;
      const { played, market, people } = this.processDay();
      events.push(...market, ...people);
      // Continuar também para no que pede atenção: mercado e mensagens importantes.
      const nowClub = this.world.career.clubId;
      let stop =
        stopOnMatch &&
        (careerClub !== null || nowClub !== null || people.some((e) => e.type === 'message' && e.important)) &&
        (market.some((e) => ATTENTION.has(e.type)) ||
          people.some((e) => (e.type === 'message' && e.important) || e.type === 'directorFired' || ATTENTION.has(e.type) || e.type === 'directorLeft'));
      const win = this.market.window();
      if (careerClub !== null && win.open && win.closesOn === this.world.date) {
        const closing: DomainEvent = { type: 'windowClosing', date: this.world.date };
        events.push(closing, ...this.life.onMarketEvents([closing]));
        if (stopOnMatch) stop = true;
      }
      for (const fixture of played) {
        const involves = careerClub !== null && (fixture.homeId === careerClub || fixture.awayId === careerClub);
        if (involves) events.push({ type: 'matchPlayed', fixtureId: fixture.id, involvesCareerClub: true });
        if (stopOnMatch && involves) stop = true;
      }
      if (stop) break;
    }
    events.unshift({ type: 'advanced', from, to: this.world.date });
    return { ok: true, events };
  }

  /** Um dia de jogo: mercado, pessoas, recuperação, lesões que terminam e partidas do dia. */
  private processDay(): { played: Fixture[]; market: DomainEvent[]; people: DomainEvent[] } {
    const today = this.world.date;
    // Contratos que vencem hoje saem antes da virada: a IA completa o elenco depois.
    const market = this.market.onDay();
    const turn = this.seasonTurn();
    const people = [...turn, ...this.people.onMarketEvents(market, true), ...this.life.onMarketEvents(market), ...this.people.onDay(), ...this.finance.onDay(), ...this.life.onDay()];
    people.push(...this.career.onEvents([...market, ...people]), ...this.career.onDay());
    const playing = new Set<string>();
    const todays = this.world.fixtures.filter((f) => f.date === today && !f.score);
    for (const f of todays) {
      playing.add(f.homeId);
      playing.add(f.awayId);
    }

    const bonus = new Map<string, number>();
    for (const club of Object.values(this.world.clubs)) bonus.set(club.id, this.people.effects(club.id).recoveryBonus);
    for (const p of Object.values(this.world.players)) {
      if (p.injury && p.injury.until <= today) p.injury = null;
      // Recupera ~10 pontos por dia; mais com fôlego e com bom preparador físico.
      const recovery = p.injury ? 4 : 7 + p.attributes.stamina * 0.25 + (p.clubId ? (bonus.get(p.clubId) ?? 0) : 0);
      p.condition = Math.min(100, Math.round(p.condition + recovery));
    }

    const careerClub = this.world.career.clubId;
    for (const fixture of todays) {
      this.playFixture(fixture);
      if (careerClub && (fixture.homeId === careerClub || fixture.awayId === careerClub)) {
        const after = [...this.people.afterCareerMatch(fixture), ...this.life.afterCareerMatch(fixture)];
        people.push(...after, ...this.career.onEvents(after));
      }
    }
    if (todays.length > 0) this.drawCupRounds(today);
    people.push(...this.checkFired());
    return { played: todays, market, people };
  }

  private playFixture(fixture: Fixture): void {
    const competition = this.world.competitions[fixture.competitionId];
    const params = competition ? this.data.simParams[competition.simParamsId] : undefined;
    const home = this.world.clubs[fixture.homeId];
    const away = this.world.clubs[fixture.awayId];
    if (!competition || !params || !home || !away) throw new Error(`fixture ${fixture.id} has missing references`);
    const team = (club: Club) => ({
      club,
      coach: this.people.coachForMatch(club),
      squad: this.squads.get(club.id) ?? [],
      favored: this.people.favoredFor(club.id),
    });
    const suspendedBefore = new Set(
      [...(this.squads.get(home.id) ?? []), ...(this.squads.get(away.id) ?? [])].filter((p) => p.suspendedMatches > 0).map((p) => p.id),
    );
    const crowd = this.finance.crowdFor(fixture);
    const { report, effects } = simulateMatch(
      { fixtureId: fixture.id, date: fixture.date, home: team(home), away: team(away), params, crowd },
      this.rng,
    );

    const score: [number, number] = [0, 0];
    for (const g of report.goals) score[g.side === 'home' ? 0 : 1]++;
    fixture.score = score;
    this.standingsCache.delete(competition.id);
    if (competition.type === 'cup') {
      if (score[0] === score[1]) fixture.penalties = shootout(this.rng);
      const winner = winnerOf(fixture);
      const prize = this.data.competitions.find((c) => c.id === competition.id)?.prizeByRoundCents?.[fixture.round - 1] ?? 0;
      if (winner && prize > 0) this.finance.cupPrize(winner, cents(prize));
    }
    // Súmula completa só onde o diretor olha: a competição do clube dele
    // (o mundo fictício guarda tudo, como nas Fases 1 a 4).
    const careerClub = this.world.career.clubId;
    if (this.world.dataset !== 'real' || (careerClub !== null && competition.clubIds.includes(careerClub))) this.world.reports[fixture.id] = report;
    this.finance.afterMatch(fixture, report);

    // Quem cumpriu suspensão neste jogo.
    for (const id of suspendedBefore) {
      const p = this.world.players[id];
      if (p) p.suspendedMatches = Math.max(0, p.suspendedMatches - 1);
    }
    this.applyReport(report, score, effects.conditionAfter);
    this.market.afterMatch(report, home.id, away.id);
  }

  /** Sorteia as próximas fases das copas cujas fases atuais terminaram hoje. */
  private drawCupRounds(today: GameDate): void {
    let added = false;
    for (const comp of Object.values(this.world.competitions)) {
      if (comp.type !== 'cup') continue;
      const next = advanceCup(this.rng, comp, this.world.fixtures, today);
      if (next.length === 0) continue;
      this.world.fixtures.push(...next);
      added = true;
    }
    if (added) this.world.fixtures.sort((a, b) => a.date - b.date);
  }

  private applyReport(report: MatchReport, score: readonly [number, number], conditionAfter: Readonly<Record<string, number>>): void {
    const subsOn = new Set(report.subs.map((s) => s.onId));
    const sides = [
      ['home', report.lineups.home, score[0] - score[1]],
      ['away', report.lineups.away, score[1] - score[0]],
    ] as const;
    for (const [, lineup, margin] of sides) {
      for (const line of lineup) {
        const p = this.world.players[line.playerId];
        if (!p) continue;
        p.stats.apps++;
        if (!subsOn.has(p.id)) p.stats.starts++;
        p.stats.minutes += line.minutes;
        p.stats.ratingSum += line.rating;
        p.condition = conditionAfter[p.id] ?? p.condition;
        const resultMood = margin > 0 ? 3 : margin < 0 ? -3 : 0;
        p.morale = clamp(Math.round(p.morale + resultMood + (line.rating - 65) / 8), 0, 100);
      }
    }
    for (const g of report.goals) {
      const scorer = this.world.players[g.scorerId];
      if (scorer) scorer.stats.goals++;
      const assister = g.assistId ? this.world.players[g.assistId] : undefined;
      if (assister) assister.stats.assists++;
    }
    const yellowsThisMatch = new Map<string, number>();
    for (const c of report.cards) {
      const p = this.world.players[c.playerId];
      if (!p) continue;
      if (!c.red) {
        p.stats.yellows++;
        yellowsThisMatch.set(p.id, (yellowsThisMatch.get(p.id) ?? 0) + 1);
        p.yellowAccum++;
        continue;
      }
      p.stats.reds++;
      const secondYellow = (yellowsThisMatch.get(p.id) ?? 0) > 0;
      if (secondYellow) p.yellowAccum = Math.max(0, p.yellowAccum - 1);
      p.suspendedMatches += secondYellow ? 1 : 2;
    }
    for (const id of yellowsThisMatch.keys()) {
      const p = this.world.players[id];
      if (p && p.yellowAccum >= YELLOWS_FOR_SUSPENSION) {
        p.yellowAccum -= YELLOWS_FOR_SUSPENSION;
        p.suspendedMatches++;
      }
    }
    for (const inj of report.injuries) {
      const p = this.world.players[inj.playerId];
      if (!p) continue;
      const kind = inj.days >= 30 ? 'knee' : inj.days >= 14 ? 'hamstring' : inj.days >= 7 ? 'muscle' : 'bruise';
      // Médico e fisioterapeuta encurtam (ou alongam) a recuperação.
      const days = Math.max(1, Math.round(inj.days * this.people.effects(p.clubId).injuryMultiplier * this.life.injuryFactor(p.clubId)));
      p.injury = { kind, until: addDays(this.world.date, days) };
    }
  }

  /** Escolha do primeiro clube (GDD 3.3); depois, só por vagas e propostas. */
  private takeJob(clubId: string): CommandResult {
    if (this.world.career.clubId) return fail('alreadyEmployed');
    const club = this.world.clubs[clubId];
    if (!club) return fail('unknownClub');
    if (!this.career.isFirstJob()) return fail('applyInstead');
    if (!this.career.canManage(club)) return fail('reputationTooLow');
    const events = this.join(clubId);
    this.career.onJoined(clubId, directorWage(club.reputation), CONTRACT_YEARS);
    return { ok: true, events };
  }

  /** Assume um clube: finanças, clube vivo e pessoas se preparam. */
  private join(clubId: string): DomainEvent[] {
    this.world.career.clubId = clubId;
    // Propostas de patrocínio antes da boas-vindas: a carta do presidente fica no topo.
    const money = this.finance.onTakeJob(clubId);
    const life = this.life.onTakeJob(clubId);
    return [{ type: 'jobTaken', clubId }, ...money, ...life, ...this.people.onTakeJob(clubId)];
  }

  // ------------------------------------------------------------ temporada

  /** Países que viram hoje (Fase 7). */
  private seasonTurn(): DomainEvent[] {
    const events: DomainEvent[] = [];
    for (const nation of this.season.due(this.world.date)) {
      const goal = this.world.career.goal?.position ?? null;
      const r = this.season.rollover(nation);
      events.push(...this.afterRollover(r, goal));
    }
    return events;
  }

  /** País de referência da carreira: o do clube, ou o da região sem clube. */
  private homeNation(): string {
    const clubId = this.world.career.clubId;
    return (clubId ? this.world.clubs[clubId]?.nation : undefined) ?? (this.world.region === 'eur' ? 'ENG' : 'BRA');
  }

  private afterRollover(r: RolloverResult, goal: number | null): DomainEvent[] {
    const events: DomainEvent[] = [...this.career.onRollover(r, goal)];
    const home = r.nation === this.homeNation();
    if (home) this.world.season = Math.max(this.world.season, r.season);
    const clubId = this.world.career.clubId;
    const club = clubId ? this.world.clubs[clubId] : undefined;
    if (club && club.nation === r.nation) {
      this.people.newSeason();
      this.life.newSeason();
      const league = this.leagueOf(club.id);
      const moved = r.moved.get(club.id);
      const g = this.world.career.goal;
      events.push(
        this.people.post(
          'board',
          moved ? `newSeason.${moved}` : 'newSeason.same',
          {
            league: league?.name ?? '',
            budget: { money: club.finances.transferBudget },
            goal: g ? { key: `expectation.${g.expectation}` } : '',
            position: g?.position ?? 0,
            retired: r.careerRetired.length,
            names: r.careerRetired.join(', '),
          },
          { important: true, link: { kind: 'screen', id: 'board' } },
        ),
      );
    }
    if (home) events.push({ type: 'seasonStarted', nation: r.nation, season: r.season });
    return events;
  }

  /** Posição do clube na própria liga pela reputação (1 = maior). */
  private reputationRank(clubId: string): number {
    const comp = this.leagueOf(clubId);
    const ids = comp?.clubIds ?? Object.keys(this.world.clubs);
    const sorted = [...ids].sort((a, b) => (this.world.clubs[b]?.reputation ?? 0) - (this.world.clubs[a]?.reputation ?? 0) || (a < b ? -1 : 1));
    return Math.max(1, sorted.indexOf(clubId) + 1);
  }

  // ----------------------------------------------------------- apoio a pessoas

  private leagueOf(clubId: string): Competition | undefined {
    if (!this.leagueByClub) {
      this.leagueByClub = new Map();
      for (const c of Object.values(this.world.competitions)) if (c.type === 'league') for (const id of c.clubIds) this.leagueByClub.set(id, c);
    }
    return this.leagueByClub.get(clubId);
  }

  private playedFixtures(clubId: string): Fixture[] {
    const comp = this.leagueOf(clubId);
    return this.leagueFixtures(clubId).filter((f) => f.score && f.competitionId === comp?.id);
  }

  /** Jogos de liga de um clube, na ordem do calendário (índice em cache). */
  private leagueFixtures(clubId: string): readonly Fixture[] {
    if (!this.byClubCache) {
      const map = new Map<string, Fixture[]>();
      const leagues = new Set(Object.values(this.world.competitions).filter((c) => c.type === 'league').map((c) => c.id));
      for (const f of this.world.fixtures) {
        if (!leagues.has(f.competitionId)) continue;
        for (const id of [f.homeId, f.awayId]) {
          const list = map.get(id);
          if (list) list.push(f);
          else map.set(id, [f]);
        }
      }
      this.byClubCache = map;
    }
    return this.byClubCache.get(clubId) ?? [];
  }

  private standingsOf(comp: Competition): ReturnType<typeof computeStandings> {
    let rows = this.standingsCache.get(comp.id);
    if (!rows) {
      rows = computeStandings(comp, this.world.fixtures.filter((f) => f.competitionId === comp.id));
      this.standingsCache.set(comp.id, rows);
    }
    return rows;
  }

  /** Posição na liga; antes da estreia, a posição pela reputação. */
  private positionOf(clubId: string): number {
    const comp = this.leagueOf(clubId);
    if (comp && this.playedFixtures(clubId).length > 0) {
      const s = this.standing(clubId);
      if (s) return s.position;
    }
    const ids = comp?.clubIds ?? Object.keys(this.world.clubs);
    const byRep = ids
      .map((id) => this.world.clubs[id])
      .filter((c): c is Club => !!c)
      .sort((a, b) => b.reputation - a.reputation || (a.id < b.id ? -1 : 1));
    return Math.max(1, byRep.findIndex((c) => c.id === clubId) + 1);
  }

  /** Fase nos últimos cinco jogos: −1 (só derrotas) a 1 (só vitórias). */
  private form(clubId: string): number {
    const last = this.playedFixtures(clubId).slice(-5);
    if (last.length === 0) return 0;
    let sum = 0;
    for (const f of last) {
      const [h, a] = f.score ?? [0, 0];
      const diff = f.homeId === clubId ? h - a : a - h;
      sum += Math.sign(diff);
    }
    return sum / last.length;
  }

  private standing(clubId: string): { position: number; played: number; teams: number } | null {
    const comp = this.leagueOf(clubId);
    if (!comp) return null;
    const row = this.standingsOf(comp).find((r) => r.clubId === clubId);
    return row ? { position: row.position, played: row.played, teams: comp.clubIds.length } : null;
  }

  /** Expectativa da diretoria pela reputação do clube na liga (GDD 3.3). */
  private expectationOf(clubId: string): ExpectationKey {
    const league = this.leagueOf(clubId);
    const clubs = league ? league.clubIds.map((id) => this.world.clubs[id]).filter((c): c is Club => !!c) : Object.values(this.world.clubs);
    const byRep = [...clubs].sort((a, b) => b.reputation - a.reputation || (a.id < b.id ? -1 : 1)).map((c) => c.id);
    const keys: readonly ExpectationKey[] = ['title', 'continental', 'topHalf', 'midTable', 'survival'];
    const rank = Math.max(0, byRep.indexOf(clubId));
    return keys[Math.min(keys.length - 1, Math.floor((rank / clubs.length) * keys.length))] as ExpectationKey;
  }

  /** Fase mais avançada disputada pelo clube nas copas (Fase 6, metas do conselho). */
  private cupProgress(clubId: string): { reached: number; rounds: number } | null {
    let best: { reached: number; rounds: number } | null = null;
    for (const comp of Object.values(this.world.competitions)) {
      if (comp.type !== 'cup' || !comp.clubIds.includes(clubId)) continue;
      let reached = 0;
      for (const f of this.world.fixtures) {
        if (f.competitionId === comp.id && f.score && (f.homeId === clubId || f.awayId === clubId)) reached = Math.max(reached, f.round);
      }
      if (!best || reached > best.reached) best = { reached, rounds: comp.rounds };
    }
    return best;
  }

  private goalFor(clubId: string): { expectation: ExpectationKey; position: number } {
    const expectation = this.expectationOf(clubId);
    const comp = this.leagueOf(clubId);
    return { expectation, position: goalPosition(expectation, comp?.clubIds.length ?? 20, comp?.relegation ?? 4) };
  }

  // -------------------------------------------------------------- consultas

  private reindex(): void {
    this.squads.clear();
    this.loanedOut.clear();
    for (const p of Object.values(this.world.players)) {
      if (p.loan) {
        const out = this.loanedOut.get(p.loan.parentClubId);
        if (out) out.push(p);
        else this.loanedOut.set(p.loan.parentClubId, [p]);
      }
      if (!p.clubId) continue;
      const list = this.squads.get(p.clubId);
      if (list) list.push(p);
      else this.squads.set(p.clubId, [p]);
    }
  }

  private clubRef(id: string): ClubRef {
    const c = this.world.clubs[id];
    if (!c) return { id, name: id, popularName: id, shortName: id.slice(0, 3).toUpperCase(), primaryColor: '#808080', secondaryColor: '#808080' };
    return { id: c.id, name: c.name, popularName: c.popularName, shortName: c.shortName, primaryColor: c.colors.primary, secondaryColor: c.colors.secondary };
  }

  private fixtureView(f: Fixture): FixtureView {
    return {
      id: f.id,
      round: f.round,
      date: f.date,
      home: this.clubRef(f.homeId),
      away: this.clubRef(f.awayId),
      score: f.score,
      penalties: f.penalties ?? null,
      hasReport: f.id in this.world.reports,
    };
  }

  /** Próximo jogo ainda não disputado (do clube, ou de qualquer um se nulo). */
  /** Próximo jogo de liga (a premiação sai quando a liga do clube acaba, copa à parte). */
  private nextLeagueFixture(clubId: string): Fixture | null {
    return this.leagueFixtures(clubId).find((f) => !f.score) ?? null;
  }

  private nextFixture(clubId: string | null): Fixture | null {
    for (const f of this.world.fixtures) {
      if (f.score || f.date <= this.world.date) continue;
      if (clubId === null || f.homeId === clubId || f.awayId === clubId) return f;
    }
    return null;
  }

  private summary(): ShellSummary {
    const clubId = this.world.career.clubId;
    const next = this.nextFixture(clubId);
    let nextMatch: NextMatch | null = null;
    if (next) {
      const comp = this.world.competitions[next.competitionId];
      nextMatch = {
        fixtureId: next.id,
        date: next.date,
        competitionShort: comp?.shortName ?? '',
        round: next.round,
        home: this.clubRef(next.homeId),
        away: this.clubRef(next.awayId),
      };
    }
    return {
      date: this.world.date,
      season: this.world.competitions[this.defaultCompetitionId() ?? '']?.season ?? this.world.season,
      crossesYear: this.world.competitions[this.defaultCompetitionId() ?? '']?.crossesYear ?? false,
      region: this.world.region ?? 'bra',
      career: { startDate: this.world.startDate, daysPlayed: this.world.career.daysPlayed },
      club: clubId ? this.clubRef(clubId) : null,
      nextCommitment: next ? { date: next.date, kind: 'match', labelKey: 'commitment.match' } : null,
      nextMatch,
      pending: this.pending(),
      relations: clubId ? { ...this.world.career.relations } : null,
      goal: clubId ? this.world.career.goal : null,
      seasonOver: next === null,
      window: this.market.window(),
      director: {
        name: ((p) => p.nickname ?? `${p.firstName} ${p.lastName}`)(this.world.career.profile),
        reputation: this.world.career.profile.reputation,
        firstJob: this.career.isFirstJob(),
        jobOffers: this.world.jobs.offers.filter((o) => o.status === 'pending').length,
      },
    };
  }

  /** Pendências por tela da barra lateral: só o que pede ação sua. */
  private pending(): Record<string, number> {
    const clubId = this.world.career.clubId;
    const jobs = this.world.jobs.offers.filter((o) => o.status === 'pending').length + this.world.jobs.applications.filter((a) => a.status === 'interview').length;
    if (!clubId) return jobs ? { profile: jobs } : {};
    const m = this.world.market;
    const out: Record<string, number> = {};
    const market = m.offers.filter((o) => o.status === 'pending').length + m.negotiations.filter((n) => n.stage !== 'closed').length;
    if (market) out['market'] = market;
    const expiring = (this.squads.get(clubId) ?? []).filter(
      (p) => !p.loan && p.contract && p.contract.endDate - this.world.date <= PRECONTRACT_DAYS && !this.market.openNegotiationFor(p.id),
    ).length;
    if (expiring) out['contracts'] = expiring;
    const inbox = this.world.people.messages.filter((x) => x.important && !x.read).length;
    if (inbox) out['inbox'] = inbox;
    const coachId = this.world.clubs[clubId]?.coachId;
    const coach = coachId ? this.world.coaches[coachId] : undefined;
    const requests = this.world.people.requests.filter((r) => r.status === 'open').length + (coach?.interim ? 1 : 0);
    if (requests) out['coach'] = requests;
    const money = this.finance.pending(clubId);
    if (money.finances) out['finances'] = money.finances;
    if (jobs) out['profile'] = jobs;
    if (money.sponsors) out['sponsors'] = money.sponsors;
    return out;
  }

  private wageBill(clubId: string): Cents {
    return this.market.wageBill(clubId);
  }

  private squadLevel(clubId: string): number {
    const top = (this.squads.get(clubId) ?? []).map((p) => p.ability).sort((a, b) => b - a).slice(0, 11);
    return top.length ? top.reduce((s, a) => s + a, 0) / top.length : 0;
  }

  private clubOptions(): ClubOption[] {
    const clubs = Object.values(this.world.clubs);
    const byRep = [...clubs].sort((a, b) => b.reputation - a.reputation || (a.id < b.id ? -1 : 1)).map((c) => c.id);
    const levels = new Map(clubs.map((c) => [c.id, this.squadLevel(c.id)]));
    // Dificuldade pelo elenco dentro da própria liga.
    const rankInLeague = new Map<string, number>();
    for (const comp of Object.values(this.world.competitions)) {
      if (comp.type !== 'league') continue;
      const sorted = [...comp.clubIds].sort((a, b) => (levels.get(b) ?? 0) - (levels.get(a) ?? 0));
      sorted.forEach((id, i) => rankInLeague.set(id, i / sorted.length));
    }
    const difficulties: readonly DifficultyKey[] = ['easy', 'normal', 'hard', 'veryHard'];
    return byRep.map((id) => {
      const c = this.world.clubs[id] as Club;
      const league = this.leagueOf(id);
      const rank = rankInLeague.get(id) ?? 0.5;
      return {
        ...this.clubRef(id),
        city: c.city,
        state: c.state,
        reputation: c.reputation,
        stadium: c.stadium.name,
        capacity: c.stadium.capacity,
        squadLevel: starsFor(levels.get(id) ?? 0),
        expectation: this.expectationOf(id),
        difficulty: difficulties[Math.min(difficulties.length - 1, Math.floor(rank * difficulties.length))] as DifficultyKey,
        transferBudget: c.finances.transferBudget,
        wageBudgetWeekly: c.finances.wageBudgetWeekly,
        wageBillWeekly: this.wageBill(id),
        balance: c.finances.balance,
        debt: c.finances.debt,
        model: c.model,
        nation: c.nation,
        leagueId: league?.id ?? '',
        leagueName: league?.name ?? '',
        tier: league?.tier ?? 1,
        available: this.career.canManage(c),
      };
    });
  }

  private squadRow(p: Player): SquadRow {
    return {
      id: p.id,
      name: playerName(p),
      positions: p.positions,
      age: ageOn(p.birthDate, this.world.date),
      nationality: p.nationality,
      ability: p.ability,
      stars: starsFor(p.ability),
      potentialStars: starsFor(p.potential),
      condition: p.condition,
      morale: p.morale,
      wageWeekly: p.contract?.wageWeekly ?? ZERO,
      contractEnd: p.contract?.endDate ?? null,
      value: p.value,
      apps: p.stats.apps,
      goals: p.stats.goals,
      assists: p.stats.assists,
      avgRating: p.stats.apps ? Math.round(p.stats.ratingSum / p.stats.apps) : null,
      injury: p.injury,
      suspended: p.suspendedMatches,
    };
  }

  private squadView(clubId: string | null): SquadView | null {
    if (!clubId || !this.world.clubs[clubId]) return null;
    const club = this.world.clubs[clubId] as Club;
    const coach = club.coachId ? this.world.coaches[club.coachId] : undefined;
    const order = ['GK', 'RB', 'CB', 'LB', 'DM', 'CM', 'AM', 'RW', 'LW', 'ST'];
    const rows = (this.squads.get(clubId) ?? [])
      .map((p) => this.squadRow(p))
      .sort((a, b) => order.indexOf(a.positions[0] ?? 'CM') - order.indexOf(b.positions[0] ?? 'CM') || b.ability - a.ability);
    return {
      club: this.clubRef(clubId),
      coach: coach ? { name: `${coach.firstName} ${coach.lastName}`, formation: coach.formation } : null,
      rows,
      wageBillWeekly: this.wageBill(clubId),
    };
  }

  private playerView(playerId: string): PlayerView | null {
    const p = this.world.players[playerId];
    if (!p) return null;
    const knowledge = this.market.knowledgeOf(p);
    const recent: PlayerView['recent'][number][] = [];
    for (let i = this.world.fixtures.length - 1; i >= 0 && recent.length < 5; i--) {
      const f = this.world.fixtures[i] as Fixture;
      if (!f.score || !p.clubId || (f.homeId !== p.clubId && f.awayId !== p.clubId)) continue;
      const report = this.world.reports[f.id];
      if (!report) continue;
      const home = f.homeId === p.clubId;
      const line = (home ? report.lineups.home : report.lineups.away).find((l) => l.playerId === p.id);
      if (!line) continue;
      recent.push({
        fixtureId: f.id,
        date: f.date,
        opponent: this.clubRef(home ? f.awayId : f.homeId),
        rating: line.rating,
        minutes: line.minutes,
        goals: report.goals.filter((g) => g.scorerId === p.id).length,
      });
    }
    return {
      id: p.id,
      name: playerName(p),
      fullName: `${p.firstName} ${p.lastName}`,
      positions: p.positions,
      birthDate: p.birthDate,
      age: ageOn(p.birthDate, this.world.date),
      nationality: p.nationality,
      foot: p.foot,
      club: p.clubId ? this.clubRef(p.clubId) : null,
      knowledge,
      attributes: this.marketViews.attributeRanges(p, knowledge),
      personality: knowledge >= 60 ? p.personality : null,
      stars: this.marketViews.starsRange(p, knowledge, 'ability'),
      potentialStars: this.marketViews.starsRange(p, knowledge, 'potential'),
      grade: this.marketViews.grade(p, knowledge),
      condition: p.condition,
      morale: p.morale,
      value: p.value,
      contract: p.contract,
      injury: p.injury,
      suspended: p.suspendedMatches,
      stats: p.stats,
      recent,
      loan: p.loan ? { parent: this.clubRef(p.loan.parentClubId), until: p.loan.until } : null,
      market: this.marketViews.playerMarket(p),
      agent: (() => {
        const a = this.peopleViews.agentOf(p);
        return a ? { id: a.id, name: a.name } : null;
      })(),
    };
  }

  /** Liga do clube do diretor; sem clube, a principal liga da região. */
  private defaultCompetitionId(): string | undefined {
    const career = this.world.career.clubId;
    const mine = career ? this.leagueOf(career) : undefined;
    if (mine) return mine.id;
    const nation = this.world.region === 'eur' ? 'ENG' : 'BRA';
    const leagues = Object.values(this.world.competitions).filter((c) => c.type === 'league');
    return (leagues.find((c) => c.nation === nation && c.tier === 1) ?? leagues[0])?.id;
  }

  private competitionView(competitionId: string | undefined): CompetitionView | null {
    const comp = this.world.competitions[competitionId ?? this.defaultCompetitionId() ?? ''];
    if (!comp) return null;
    const fixtures = this.world.fixtures.filter((f) => f.competitionId === comp.id);
    const pending = fixtures.find((f) => !f.score);
    const base = {
      id: comp.id,
      name: comp.name,
      shortName: comp.shortName,
      type: comp.type,
      season: comp.season,
      crossesYear: comp.crossesYear ?? false,
      rounds: comp.rounds,
      currentRound: pending?.round ?? (fixtures.length ? Math.max(...fixtures.map((f) => f.round)) : 1),
    };
    if (comp.type === 'cup') {
      return {
        ...base,
        standings: [],
        cupRounds: Array.from({ length: comp.rounds }, (_, i) => {
          const round = i + 1;
          const games = fixtures.filter((f) => f.round === round);
          return { round, key: roundKey(comp.clubIds.length, round), date: games[0]?.date ?? comp.roundDates?.[i] ?? this.world.date, fixtures: games.map((f) => this.fixtureView(f)) };
        }),
        byes: (comp.byes ?? []).map((id) => this.clubRef(id)),
        champion: ((id) => (id ? this.clubRef(id) : null))(cupChampion(comp, fixtures)),
      };
    }
    const rows = this.standingsOf(comp);
    return {
      ...base,
      cupRounds: [],
      byes: [],
      champion: null,
      standings: rows.map((r) => ({
        position: r.position,
        club: this.clubRef(r.clubId),
        played: r.played,
        won: r.won,
        drawn: r.drawn,
        lost: r.lost,
        goalsFor: r.goalsFor,
        goalsAgainst: r.goalsAgainst,
        goalDifference: goalDifference(r),
        points: r.points,
        form: r.form,
        zone:
          comp.tier === 1 && r.position === 1
            ? 'title'
            : r.position <= comp.promotion
              ? 'promotion'
              : r.position > rows.length - comp.relegation
                ? 'relegation'
                : null,
      })),
    };
  }

  /** Competições do mundo: as do clube do diretor primeiro, depois por país e divisão. */
  private competitionList(): CompetitionRef[] {
    const career = this.world.career.clubId;
    const home = career ? this.world.clubs[career]?.nation : this.world.region === 'eur' ? 'ENG' : 'BRA';
    return Object.values(this.world.competitions)
      .map((c) => ({
        id: c.id,
        name: c.name,
        shortName: c.shortName,
        nation: c.nation,
        type: c.type,
        tier: c.tier,
        season: c.season,
        crossesYear: c.crossesYear ?? false,
        mine: career !== null && c.clubIds.includes(career),
      }))
      .sort(
        (a, b) =>
          Number(b.mine) - Number(a.mine) ||
          Number(b.nation === home) - Number(a.nation === home) ||
          (a.nation < b.nation ? -1 : a.nation > b.nation ? 1 : 0) ||
          Number(a.type === 'cup') - Number(b.type === 'cup') ||
          a.tier - b.tier,
      );
  }

  private fixtureList(competitionId: string | undefined, clubId: string | undefined): FixtureView[] {
    const compId = competitionId ?? this.defaultCompetitionId();
    return this.world.fixtures
      .filter((f) => f.competitionId === compId && (!clubId || f.homeId === clubId || f.awayId === clubId))
      .map((f) => this.fixtureView(f));
  }

  private matchView(fixtureId: string): MatchView | null {
    const fixture = this.world.fixtures.find((f) => f.id === fixtureId);
    const report = this.world.reports[fixtureId];
    if (!fixture || !report) return null;
    const people: Record<string, { id: string; name: string }> = {};
    for (const line of [...report.lineups.home, ...report.lineups.away]) {
      const p = this.world.players[line.playerId];
      if (p) people[p.id] = { id: p.id, name: playerName(p) };
    }
    return {
      fixture: this.fixtureView(fixture),
      competitionShort: this.world.competitions[fixture.competitionId]?.shortName ?? '',
      report,
      people,
      stadium: this.world.clubs[fixture.homeId]?.stadium.name ?? '',
    };
  }

  private calendar(from: GameDate, to: GameDate): CalendarDay[] {
    const clubId = this.world.career.clubId;
    const days = new Map<number, FixtureView[]>();
    for (const f of this.world.fixtures) {
      if (f.date < from || f.date > to) continue;
      if (clubId && f.homeId !== clubId && f.awayId !== clubId) continue;
      const list = days.get(f.date) ?? [];
      list.push(this.fixtureView(f));
      days.set(f.date, list);
    }
    return [...days.entries()].sort((a, b) => a[0] - b[0]).map(([date, fixtures]) => ({ date: date as GameDate, fixtures }));
  }

  private search(text: string): SearchHit[] {
    const q = normalize(text.trim());
    if (q.length < 2) return [];
    const hits: SearchHit[] = [];
    for (const c of Object.values(this.world.clubs)) {
      if (normalize(`${c.name} ${c.popularName} ${c.shortName} ${c.nickname ?? ''} ${c.city}`).includes(q)) {
        hits.push({ kind: 'club', id: c.id, label: c.name, detail: c.city });
      }
    }
    for (const p of Object.values(this.world.players)) {
      if (hits.length >= SEARCH_LIMIT * 2) break;
      if (p.retired) continue;
      if (normalize(`${p.firstName} ${p.lastName} ${p.knownAs ?? ''}`).includes(q)) {
        hits.push({ kind: 'player', id: p.id, label: playerName(p), detail: p.clubId ? this.clubRef(p.clubId).shortName : '' });
      }
    }
    return hits.slice(0, SEARCH_LIMIT);
  }
}

function fail(code: EngineErrorCode): CommandResult {
  return { ok: false, error: { code } };
}

function marketResult(r: MarketResult): CommandResult {
  return r.ok ? { ok: true, events: r.events } : fail(r.code);
}
