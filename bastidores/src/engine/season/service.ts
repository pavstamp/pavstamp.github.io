import { gameDate, type GameDate } from '../core/gameDate';
import type { Rng } from '../core/rng';
import { computeStandings } from '../competition/standings';
import { cupChampion } from '../competition/cup';
import { ageOn } from '../people/ability';
import { generatePlayer } from '../people/generate';
import { expectedWeeklyWage } from '../market/valuation';
import { contractEndFor } from '../market/contracts';
import type { Club, Competition, Player, SeasonRecord, WorldState } from '../state/world';
import { buildFixtures, competitionFromFile, createCup, derivedFinances } from '../world/create';
import type { GameData } from '../world/data';
import { AI_SQUAD_TARGET, REGEN_AGES, applyMovements, reputationAfter, retirementChance, seasonBudget, type LeagueTable, type Movement } from './rollover';

export interface SeasonHost {
  readonly world: WorldState;
  readonly rng: Rng;
  readonly data: GameData;
  squadOf(clubId: string): readonly Player[];
  /** Posição mais carente do elenco (a mesma da IA do mercado). */
  neededRole(clubId: string): Player['positions'][number] | null;
  /** Índices e caches do motor ficam velhos depois da virada. */
  invalidate(): void;
}

/** O que mudou para um país na virada. */
export interface RolloverResult {
  readonly nation: string;
  readonly season: number;
  readonly record: SeasonRecord;
  readonly moved: ReadonlyMap<string, Movement>;
  /** Aposentados que estavam no clube do diretor (nomes). */
  readonly careerRetired: readonly string[];
  readonly regens: number;
}

/**
 * Virada de temporada por país (Fase 7). Cada país vira quando a sua
 * temporada acabou: 1º de janeiro para calendários de ano cheio (Brasil),
 * 1º de julho para os que atravessam o ano (Europa). Tudo do país vira junto:
 * acesso e rebaixamento, tabelas e copas novas, aposentadorias, jovens nos
 * clubes da IA e o orçamento do ano.
 */
export class SeasonService {
  constructor(private readonly host: SeasonHost) {}

  private get world(): WorldState {
    return this.host.world;
  }

  /** Ligas de um país, da elite para baixo. */
  leaguesOf(nation: string): Competition[] {
    return Object.values(this.world.competitions)
      .filter((c) => c.type === 'league' && c.nation === nation)
      .sort((a, b) => a.tier - b.tier);
  }

  /** Dia em que o país vira para a próxima temporada. */
  boundaryOf(nation: string): GameDate | null {
    const top = this.leaguesOf(nation)[0];
    if (!top) return null;
    return gameDate(top.season + 1, top.crossesYear ? 7 : 1, 1);
  }

  /** Países cuja virada chegou. */
  due(today: GameDate): string[] {
    const nations = new Set(Object.values(this.world.competitions).filter((c) => c.type === 'league').map((c) => c.nation));
    return [...nations].filter((n) => {
      const b = this.boundaryOf(n);
      return b !== null && today >= b;
    });
  }

  rollover(nation: string): RolloverResult {
    const world = this.world;
    const rng = this.host.rng;
    const leagues = this.leaguesOf(nation);
    const cups = Object.values(world.competitions).filter((c) => c.type === 'cup' && c.nation === nation);
    const top = leagues[0] as Competition;
    const oldSeason = top.season;
    const season = oldSeason + 1;
    const compIds = new Set([...leagues, ...cups].map((c) => c.id));
    const fixturesOf = (id: string) => world.fixtures.filter((f) => f.competitionId === id);

    // 1. Classificação final e campeões.
    const tables: LeagueTable[] = leagues.map((c) => ({
      id: c.id,
      tier: c.tier,
      promotion: c.promotion,
      relegation: c.relegation,
      order: computeStandings(c, fixturesOf(c.id)).map((r) => r.clubId),
    }));
    const record: SeasonRecord = {
      nation,
      season: oldSeason,
      crossesYear: top.crossesYear ?? false,
      leagues: leagues.map((c, i) => ({ competitionId: c.id, name: c.name, tier: c.tier, order: [...(tables[i] as LeagueTable).order] })),
      cups: cups.map((c) => ({ competitionId: c.id, name: c.name, championId: cupChampion(c, fixturesOf(c.id)) })),
    };
    world.history.seasons.push(record);

    // 2. Acesso, rebaixamento e reputação.
    const { members, moved } = applyMovements(tables);
    for (const t of tables) {
      const byRep = [...t.order].sort((a, b) => (world.clubs[b]?.reputation ?? 0) - (world.clubs[a]?.reputation ?? 0) || (a < b ? -1 : 1));
      t.order.forEach((id, i) => {
        const club = world.clubs[id];
        if (club) club.reputation = reputationAfter(club.reputation, i + 1, byRep.indexOf(id) + 1, t.order.length, moved.get(id) ?? null);
      });
    }

    // 3. Tabelas e copas novas (os jogos e súmulas antigos saem do save).
    const dropped = new Set(world.fixtures.filter((f) => compIds.has(f.competitionId)).map((f) => f.id));
    world.fixtures = world.fixtures.filter((f) => !dropped.has(f.id));
    for (const id of dropped) delete world.reports[id];
    for (const c of leagues) {
      const file = this.host.data.competitions.find((f) => f.id === c.id);
      if (!file) continue;
      const template = this.host.data.calendars[file.calendarId];
      const comp = competitionFromFile(file, season, members.get(c.id) ?? c.clubIds, template);
      world.competitions[c.id] = comp;
      world.fixtures.push(...buildFixtures(rng, this.host.data, file, comp));
    }
    for (const c of cups) {
      const file = this.host.data.competitions.find((f) => f.id === c.id);
      const template = file ? this.host.data.calendars[file.calendarId] : undefined;
      if (!file || !template) continue;
      world.competitions[c.id] = createCup(rng, file, template, season, world.competitions, world.clubs, world.fixtures);
    }
    world.fixtures.sort((a, b) => a.date - b.date);

    // 4. Jogadores: números zerados, aposentadorias.
    const clubIds = new Set(leagues.flatMap((c) => world.competitions[c.id]?.clubIds ?? []));
    const today = world.date;
    const careerId = world.career.clubId;
    const careerRetired: string[] = [];
    for (const p of Object.values(world.players)) {
      if (p.retired) continue;
      const here = p.clubId ? clubIds.has(p.clubId) : p.nationality === nation;
      if (!here) continue;
      p.stats = { apps: 0, starts: 0, minutes: 0, goals: 0, assists: 0, yellows: 0, reds: 0, ratingSum: 0 };
      p.yellowAccum = 0;
      p.suspendedMatches = 0;
      if (p.loan) continue;
      if (!rng.chance(retirementChance(ageOn(p.birthDate, today), p.ability))) continue;
      if (p.clubId === careerId) careerRetired.push(p.knownAs ?? `${p.firstName} ${p.lastName}`);
      p.retired = true;
      p.clubId = null;
      p.contract = null;
      p.injury = null;
      world.history.retired++;
    }
    this.host.invalidate();

    // 5. Clubes da IA completam o elenco com jovens.
    let regens = 0;
    for (const id of clubIds) {
      if (id === careerId) continue;
      const club = world.clubs[id];
      if (!club) continue;
      for (let guard = 0; this.host.squadOf(id).length < AI_SQUAD_TARGET && guard < 20; guard++) {
        const role = this.host.neededRole(id) ?? 'CM';
        const p = this.regen(club, role, `rg-${nation}-${season}-${++regens}`);
        world.players[p.id] = p;
        this.host.invalidate();
      }
    }

    // 6. Orçamento do ano.
    for (const id of clubIds) {
      const club = world.clubs[id];
      if (!club) continue;
      const base = derivedFinances({ reputation: club.reputation, nation: club.nation, model: club.model }).transferBudgetCents;
      club.finances.transferBudget = seasonBudget(base, club.finances.balance);
    }
    return { nation, season, record, moved, careerRetired, regens };
  }

  /** Jovem de 17 a 19 anos para um clube da IA, contrato de três anos. */
  private regen(club: Club, role: Player['positions'][number], id: string): Player {
    const rng = this.host.rng;
    const age = rng.pick(REGEN_AGES);
    const p = generatePlayer(
      { rng, today: this.world.date, clubId: club.id, clubReputation: club.reputation, nextId: () => id, nation: club.nation, age },
      role,
    );
    p.contract = { wageWeekly: expectedWeeklyWage(p.ability, club.reputation), endDate: contractEndFor(this.world.date, 3), releaseClause: null };
    return p;
  }
}
