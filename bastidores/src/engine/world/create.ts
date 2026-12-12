import { gameDate, type GameDate } from '../core/gameDate';
import { cents } from '../core/money';
import { Rng } from '../core/rng';
import { doubleRoundRobin, singleRoundRobin } from '../calendar/roundRobin';
import { matchDate, roundSlots } from '../calendar/seasonCalendar';
import type { ClubFile, CompetitionFile } from '../data/schemas';
import { generateCoach, generateSquad } from '../people/generate';
import type { Club, Coach, Competition, Fixture, Player, WorldState } from '../state/world';
import { loadGameData, type GameData } from './data';
import { emptyMarket, initMarket } from './marketInit';
import { initPeople } from './peopleInit';
import { initFinance } from './financeInit';

/** Início padrão para carreiras no Brasil (GDD 3.2): 2 de janeiro. */
export const DEFAULT_START = { month: 1, day: 2 } as const;
export const NEUTRAL_RELATION = 50;

export interface NewWorldOptions {
  readonly seed: string;
  readonly startYear: number;
}

function clubFromFile(file: ClubFile): Club {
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
      balance: cents(file.finances.balanceCents),
      transferBudget: cents(file.finances.transferBudgetCents),
      wageBudgetWeekly: cents(file.finances.wageBudgetWeeklyCents),
      debt: cents(file.finances.debtCents),
    },
    rivals: [...file.rivals],
    coachId: null,
  };
}

export function competitionFromFile(file: CompetitionFile, season: number, clubIds: readonly string[]): Competition {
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
    rounds: (clubIds.length - 1) * file.legs,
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

export function createWorld({ seed, startYear }: NewWorldOptions, data: GameData = loadGameData()): WorldState {
  const rng = Rng.fromSeed(seed);
  const start: GameDate = gameDate(startYear, DEFAULT_START.month, DEFAULT_START.day);

  const clubs: Record<string, Club> = {};
  const players: Record<string, Player> = {};
  const coaches: Record<string, Coach> = {};
  let playerSeq = 0;
  const nextId = () => `p${++playerSeq}`;

  for (const file of data.clubs) {
    const club = clubFromFile(file);
    // Cada clube gera com seu próprio fluxo: mudar um clube não muda os outros.
    const clubRng = rng.fork(club.id);
    for (const p of generateSquad({ rng: clubRng, today: start, clubId: club.id, clubReputation: club.reputation, nextId })) {
      players[p.id] = p;
    }
    const coach = generateCoach(clubRng, `c-${club.id}`, club.id, club.reputation, start);
    coaches[coach.id] = coach;
    club.coachId = coach.id;
    clubs[club.id] = club;
  }

  const competitions: Record<string, Competition> = {};
  const fixtures: Fixture[] = [];
  for (const file of data.competitions) {
    const members = data.clubs.filter((c) => c.nation === file.nation).slice(0, file.teams).map((c) => c.id);
    const competition = competitionFromFile(file, startYear, members);
    competitions[competition.id] = competition;
    fixtures.push(...buildFixtures(rng, data, file, competition));
  }

  // Funcionários, agentes e pessoas entram em `initPeople`.
  const world = {
    seed,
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
  return world;
}
