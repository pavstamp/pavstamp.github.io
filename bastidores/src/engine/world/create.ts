import { gameDate, toYmd, type GameDate } from '../core/gameDate';
import { cents } from '../core/money';
import { Rng } from '../core/rng';
import { doubleRoundRobin, singleRoundRobin } from '../calendar/roundRobin';
import { matchDate, roundSlots } from '../calendar/seasonCalendar';
import type { CalendarTemplate, ClubFile, CompetitionFile } from '../data/schemas';
import { byesFor, cupRoundDates, cupRounds, drawFirstRound } from '../competition/cup';
import { generateCoach, generateSquad, realSquad } from '../people/generate';
import type { Club, Coach, Competition, Dataset, Fixture, Player, Region, WorldState } from '../state/world';
import { leagueMembers, loadGameData, type GameData } from './data';
import { emptyMarket, initMarket } from './marketInit';
import { initPeople } from './peopleInit';
import { initFinance } from './financeInit';
import { initLife } from './lifeInit';
import { directorFromInput, initCareer, type DirectorInput } from '../career/init';
import { BACKGROUND_RULES } from '../career/director';
import { initialPublicRep } from '../life/press';

/** Início padrão para carreiras no Brasil (GDD 3.2): 2 de janeiro. */
export const DEFAULT_START = { month: 1, day: 2 } as const;
/** Início das carreiras na Europa (GDD 3.2): 1º de julho, antes da janela. */
export const EUROPE_START = { month: 7, day: 1 } as const;
export const NEUTRAL_RELATION = 50;

export interface NewWorldOptions {
  readonly seed: string;
  readonly startYear: number;
  /** Padrão: o mundo fictício (testes); o jogo cria o real. */
  readonly dataset?: Dataset;
  readonly region?: Region;
  /** Criação do diretor (Fase 7); sem ela, um diretor padrão sem limite de reputação. */
  readonly director?: DirectorInput;
}

/** Criação do diretor com dados inválidos. */
export class InvalidDirectorError extends Error {
  constructor() {
    super('invalid director');
  }
}

export function startDateFor(region: Region, year: number): GameDate {
  const s = region === 'eur' ? EUROPE_START : DEFAULT_START;
  return gameDate(year, s.month, s.day);
}

/** Primeira rodada de um modelo de calendário num ano. */
function firstRound(template: CalendarTemplate, year: number): GameDate {
  const [mm, dd] = template.firstRoundOnOrAfter.split('-').map(Number) as [number, number];
  return gameDate(year, mm, dd);
}

/** Temporada da competição: a primeira que começa a partir do início do mundo. */
export function seasonFor(template: CalendarTemplate, start: GameDate): number {
  const { year } = toYmd(start);
  return firstRound(template, year) >= start ? year : year + 1;
}

/** Temporada que atravessa o ano (começa no segundo semestre). */
export function crossesYear(template: CalendarTemplate): boolean {
  return Number(template.firstRoundOnOrAfter.slice(0, 2)) >= 7;
}

const EURO = 100;

/**
 * Finanças iniciais quando o arquivo não traz: proporcionais à reputação
 * (exponencial, como o mercado), com dívida maior no Brasil (associações).
 * O teto salarial é ajustado depois à folha gerada.
 */
export function derivedFinances(file: Pick<ClubFile, 'reputation' | 'nation' | 'model'>): NonNullable<ClubFile['finances']> {
  const base = Math.max(800_000, 2_000_000 * Math.exp((file.reputation - 60) / 9));
  const round = (v: number) => Math.round(v / 100_000) * 100_000 * EURO;
  const debtShare = file.nation === 'BRA' ? (file.model === 'association' ? 1.6 : 0.9) : 0.6;
  return {
    balanceCents: round(base * 1.2),
    transferBudgetCents: round(base),
    wageBudgetWeeklyCents: 0,
    debtCents: round(base * debtShare),
  };
}

function clubFromFile(file: ClubFile): Club {
  const finances = file.finances ?? derivedFinances(file);
  return {
    id: file.id,
    name: file.name,
    popularName: file.popularName,
    shortName: file.shortName,
    nickname: file.nickname ?? null,
    city: file.city,
    state: file.state ?? null,
    nation: file.nation,
    colors: file.colors,
    stadium: file.stadium,
    reputation: file.reputation,
    model: file.model,
    fanBaseThousands: file.fanBaseThousands,
    finances: {
      balance: cents(finances.balanceCents),
      transferBudget: cents(finances.transferBudgetCents),
      wageBudgetWeekly: cents(finances.wageBudgetWeeklyCents),
      debt: cents(finances.debtCents),
    },
    rivals: [...file.rivals],
    coachId: null,
  };
}

export function competitionFromFile(file: CompetitionFile, season: number, clubIds: readonly string[], template?: CalendarTemplate): Competition {
  const cup = file.type === 'cup';
  return {
    id: file.id,
    name: file.name,
    shortName: file.shortName,
    nation: file.nation,
    type: file.type,
    tier: file.tier,
    season,
    clubIds: [...clubIds],
    points: file.points,
    tiebreakers: [...file.tiebreakers],
    promotion: file.promotion,
    relegation: file.relegation,
    simParamsId: file.simParamsId,
    rounds: cup ? cupRounds(clubIds.length) : (clubIds.length - 1) * file.legs,
    ...(template && crossesYear(template) ? { crossesYear: true } : {}),
  };
}

function shuffled<T>(rng: Rng, items: readonly T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}

/** Tabela da temporada: sorteio da ordem, turno/returno e datas pelo modelo. */
export function buildFixtures(rng: Rng, data: GameData, file: CompetitionFile, competition: Competition): Fixture[] {
  const order = shuffled(rng, competition.clubIds);
  let rounds = file.legs === 2 ? doubleRoundRobin(order) : singleRoundRobin(order);
  if (file.legs > 2) for (let l = 2; l < file.legs; l++) rounds = [...rounds, ...singleRoundRobin(order)];
  const template = data.calendars[file.calendarId];
  if (!template) throw new Error(`calendário ausente: ${file.calendarId}`);
  const slots = roundSlots(template, competition.season, rounds.length);
  const fixtures: Fixture[] = [];
  rounds.forEach((pairs, r) => {
    const slot = slots[r];
    if (!slot) throw new Error('slot ausente');
    pairs.forEach(([homeId, awayId], i) => {
      fixtures.push({
        id: `${competition.id}-${competition.season}-r${r + 1}-${i + 1}`,
        competitionId: competition.id,
        round: r + 1,
        date: matchDate(slot, i),
        homeId,
        awayId,
        score: null,
      });
    });
  });
  return fixtures.sort((a, b) => a.date - b.date || a.round - b.round);
}

export function createWorld({ seed, startYear, dataset = 'fictional', region = 'bra', director }: NewWorldOptions, data: GameData = loadGameData(dataset)): WorldState {
  const rng = Rng.fromSeed(seed);
  const start: GameDate = startDateFor(region, startYear);

  const clubs: Record<string, Club> = {};
  const players: Record<string, Player> = {};
  const coaches: Record<string, Coach> = {};
  let playerSeq = 0;
  const nextId = () => `p${++playerSeq}`;

  for (const file of data.clubs) {
    const club = clubFromFile(file);
    // Cada clube gera com seu próprio fluxo: mudar um clube não muda os outros.
    const clubRng = rng.fork(club.id);
    const ctx = { rng: clubRng, today: start, clubId: club.id, clubReputation: club.reputation, nextId, nation: club.nation };
    const real = data.squads[club.id];
    // Elenco real quando existe (as datas andam do ano da coleta para o ano de início).
    for (const p of real ? realSquad(ctx, real, startYear - data.squadYear) : generateSquad(ctx)) {
      players[p.id] = p;
    }
    const coach = generateCoach(clubRng, `c-${club.id}`, club.id, club.reputation, start, club.nation);
    coaches[coach.id] = coach;
    club.coachId = coach.id;
    clubs[club.id] = club;
  }

  const competitions: Record<string, Competition> = {};
  const fixtures: Fixture[] = [];
  for (const file of data.competitions) {
    const template = data.calendars[file.calendarId];
    if (!template) throw new Error(`calendário ausente: ${file.calendarId}`);
    // O mundo fictício mantém a temporada do ano de início (Fases 1 a 4).
    const season = dataset === 'fictional' ? startYear : seasonFor(template, start);
    if (file.type === 'cup') {
      const competition = createCup(rng, file, template, season, competitions, clubs, fixtures);
      competitions[competition.id] = competition;
      continue;
    }
    const members = leagueMembers(data.clubs, file).map((c) => c.id);
    const competition = competitionFromFile(file, season, members, template);
    competitions[competition.id] = competition;
    fixtures.push(...buildFixtures(rng, data, file, competition));
  }

  // Funcionários, agentes e pessoas entram em `initPeople`.
  const world = {
    seed,
    dataset,
    region,
    rng: [...rng.state] as [number, number, number, number],
    date: start,
    startDate: start,
    season: startYear,
    career: {
      clubId: null,
      daysPlayed: 0,
      relations: { president: NEUTRAL_RELATION, coach: NEUTRAL_RELATION, dressingRoom: NEUTRAL_RELATION, fans: NEUTRAL_RELATION, board: NEUTRAL_RELATION },
    },
    clubs,
    players,
    coaches,
    competitions,
    fixtures: fixtures.sort((a, b) => a.date - b.date),
    reports: {},
    market: emptyMarket(),
  } as WorldState;
  initMarket(world);
  initPeople(world);
  initFinance(world, data);
  initLife(world);
  let made: ReturnType<typeof directorFromInput> | undefined;
  if (director) {
    made = directorFromInput(director, start, new Set(data.nations.map((n) => n.code)));
    if (!made) throw new InvalidDirectorError();
  }
  initCareer(world, made ?? undefined);
  if (made && director) {
    // A trajetória muda a imagem pública inicial.
    const rep = initialPublicRep(made.attributes.communication) + BACKGROUND_RULES[director.background].publicRep;
    world.life.press.publicRep = Math.max(0, Math.min(100, rep));
  }
  return world;
}

/**
 * Monta uma copa: inscritos das ligas indicadas, folgas, datas das fases
 * desviando dos jogos das ligas e o sorteio da primeira fase.
 */
export function createCup(
  rng: Rng,
  file: CompetitionFile,
  template: CalendarTemplate,
  season: number,
  competitions: Readonly<Record<string, Competition>>,
  clubs: Readonly<Record<string, Club>>,
  fixtures: Fixture[],
): Competition {
  const entrants = (file.entrants ?? []).flatMap((id) => competitions[id]?.clubIds ?? []);
  const competition = competitionFromFile(file, season, entrants, template);
  const ids = new Set(entrants);
  const busyDays = new Set(fixtures.filter((f) => ids.has(f.homeId) || ids.has(f.awayId)).map((f) => f.date as number));
  competition.roundDates = cupRoundDates(template, season, competition.rounds, (d) => busyDays.has(d));
  competition.byes = byesFor(entrants, (id) => clubs[id]?.reputation ?? 0);
  fixtures.push(...drawFirstRound(rng, competition));
  return competition;
}
