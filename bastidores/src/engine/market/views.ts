import { type GameDate } from '../core/gameDate';
import { cents, ZERO } from '../core/money';
import { ATTRIBUTE_KEYS, type AttributeKey } from '../data/schemas';
import type {
  ClubRef,
  ContractRow,
  MarketPlayerRow,
  MarketSearchParams,
  MarketSearchResult,
  MarketStatus,
  Mood,
  NegotiationSummary,
  NegotiationView,
  OfferView,
  PlayerMarketInfo,
  Range,
  ScoutingView,
  TransferView,
} from '../commands/types';
import { ageOn } from '../people/ability';
import type { Negotiation, Player, WorldState } from '../state/world';
import { MAX_SQUAD, MIN_SQUAD, horizonOf, releaseCost } from './contracts';
import { MAX_ROUNDS } from './negotiation';
import { FULL_KNOWLEDGE, MAX_MISSIONS, MISSION_COST_CENTS, estimateRange, rangeWidth, scoutGrade, type ScoutGrade } from './scouting';
import type { MarketService } from './service';
import { expectedWeeklyWage } from './valuation';

/**
 * Visões do mercado para a interface. Nada aqui revela os limites secretos
 * de uma negociação nem atributos de quem o clube ainda não conhece.
 */
export interface ViewContext {
  readonly world: WorldState;
  readonly market: MarketService;
  clubRef(id: string): ClubRef;
  playerName(p: Player): string;
  starsFor(ability: number): number;
  squadOf(clubId: string): readonly Player[];
  agentOf(p: Player): { readonly id: string; readonly name: string; readonly commissionPct: number } | null;
  missionDays(): number;
}

export const SEARCH_ROW_LIMIT = 300;

function normalize(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

export class MarketViews {
  constructor(private readonly ctx: ViewContext) {}

  private get world() {
    return this.ctx.world;
  }
  private get today(): GameDate {
    return this.ctx.world.date;
  }

  starsRange(p: Player, knowledge: number, which: 'ability' | 'potential'): Range {
    const width = rangeWidth(knowledge) * (which === 'ability' ? 5 : 8);
    const [lo, hi] = estimateRange(p[which], width, `${p.id}:${which}`, 1, 200);
    return [this.ctx.starsFor(lo), this.ctx.starsFor(hi)];
  }

  attributeRanges(p: Player, knowledge: number): Record<AttributeKey, Range> {
    const width = rangeWidth(knowledge);
    const out = {} as Record<AttributeKey, Range>;
    for (const key of ATTRIBUTE_KEYS) out[key] = estimateRange(p.attributes[key], width, `${p.id}:${key}`);
    return out;
  }

  grade(p: Player, knowledge: number): ScoutGrade | null {
    const career = this.world.career.clubId;
    if (!career || knowledge < FULL_KNOWLEDGE || p.clubId === career) return null;
    return scoutGrade(p.ability, this.ctx.market.benchmark(career));
  }

  playerMarket(p: Player): PlayerMarketInfo {
    const career = this.world.career.clubId;
    const own = career !== null && p.clubId === career;
    const mission = this.world.market.missions.find((x) => x.playerId === p.id);
    return {
      own,
      shortlisted: this.world.market.shortlist.includes(p.id),
      listing: this.world.market.listings[p.id] ?? null,
      negotiationId: this.ctx.market.openNegotiationFor(p.id)?.id ?? null,
      scouting: mission ? { until: mission.until } : null,
      canStart: this.ctx.market.canStart(p),
      releaseCost: own && !p.loan && p.contract ? releaseCost(p.contract, this.today) : null,
    };
  }

  row(p: Player): MarketPlayerRow {
    const knowledge = this.ctx.market.knowledgeOf(p);
    return {
      id: p.id,
      name: this.ctx.playerName(p),
      positions: p.positions,
      age: ageOn(p.birthDate, this.today),
      nationality: p.nationality,
      club: p.clubId ? this.ctx.clubRef(p.clubId) : null,
      stars: this.starsRange(p, knowledge, 'ability'),
      potentialStars: this.starsRange(p, knowledge, 'potential'),
      knowledge,
      value: p.value,
      wageWeekly: p.contract?.wageWeekly ?? ZERO,
      contractEnd: p.contract?.endDate ?? null,
      onLoan: p.loan !== null,
      shortlisted: this.world.market.shortlist.includes(p.id),
      negotiating: this.ctx.market.openNegotiationFor(p.id) !== undefined,
    };
  }

  status(): MarketStatus | null {
    const career = this.world.career.clubId;
    const club = career ? this.world.clubs[career] : undefined;
    if (!career || !club) return null;
    const m = this.world.market;
    return {
      window: this.ctx.market.window(),
      transferBudget: club.finances.transferBudget,
      wageBudgetWeekly: club.finances.wageBudgetWeekly,
      wageBillWeekly: this.ctx.market.wageBill(career),
      balance: club.finances.balance,
      squadSize: this.ctx.squadOf(career).length,
      maxSquad: MAX_SQUAD,
      minSquad: MIN_SQUAD,
      missions: m.missions.length,
      maxMissions: MAX_MISSIONS,
      missionCost: cents(MISSION_COST_CENTS),
      shortlist: m.shortlist.length,
      pendingOffers: m.offers.filter((o) => o.status === 'pending').length,
      openNegotiations: m.negotiations.filter((n) => n.stage !== 'closed').length,
    };
  }

  search(params: MarketSearchParams): MarketSearchResult {
    const career = this.world.career.clubId;
    const q = params.text ? normalize(params.text.trim()) : '';
    const rows: MarketPlayerRow[] = [];
    for (const p of Object.values(this.world.players)) {
      if (p.retired) continue;
      if (!params.includeOwn && career && p.clubId === career) continue;
      if (params.clubId === 'free' ? p.clubId !== null : params.clubId && p.clubId !== params.clubId) continue;
      if (params.position && !p.positions.includes(params.position)) continue;
      if (params.nationality && p.nationality !== params.nationality) continue;
      const age = ageOn(p.birthDate, this.today);
      if (params.ageMin !== undefined && age < params.ageMin) continue;
      if (params.ageMax !== undefined && age > params.ageMax) continue;
      if (params.valueMax !== undefined && p.value > params.valueMax) continue;
      if (params.wageMax !== undefined && (p.contract?.wageWeekly ?? 0) > params.wageMax) continue;
      if (params.contractEndsBy !== undefined && p.contract && p.contract.endDate > params.contractEndsBy) continue;
      if (q && !normalize(`${p.firstName} ${p.lastName} ${p.knownAs ?? ''}`).includes(q)) continue;
      const row = this.row(p);
      if (params.minStars !== undefined && (row.stars[0] + row.stars[1]) / 2 < params.minStars) continue;
      rows.push(row);
    }
    rows.sort((a, b) => b.stars[0] + b.stars[1] - (a.stars[0] + a.stars[1]) || b.value - a.value);
    return { rows: rows.slice(0, SEARCH_ROW_LIMIT), total: rows.length };
  }

  shortlist(): MarketPlayerRow[] {
    return this.world.market.shortlist.flatMap((id) => {
      const p = this.world.players[id];
      return p ? [this.row(p)] : [];
    });
  }

  private mood(patience: number): Mood {
    return patience > 45 ? 'calm' : patience > 20 ? 'impatient' : 'irritated';
  }

  summary(n: Negotiation): NegotiationSummary {
    const p = this.world.players[n.playerId] as Player;
    const lastFee = [...n.log].reverse().find((l) => l.fee !== null)?.fee ?? null;
    const lastWage = [...n.log].reverse().find((l) => l.wage !== null)?.wage ?? null;
    return {
      id: n.id,
      player: { id: p.id, name: this.ctx.playerName(p), positions: p.positions, age: ageOn(p.birthDate, this.today) },
      seller: n.sellerId ? this.ctx.clubRef(n.sellerId) : null,
      kind: n.kind,
      stage: n.stage,
      outcome: n.outcome,
      startedOn: n.startedOn,
      updatedOn: n.updatedOn,
      awaitingYou: n.stage !== 'closed',
      lastFee,
      lastWage,
    };
  }

  negotiations(): NegotiationSummary[] {
    return [...this.world.market.negotiations]
      .sort((a, b) => Number(a.stage === 'closed') - Number(b.stage === 'closed') || b.updatedOn - a.updatedOn)
      .slice(0, 60)
      .map((n) => this.summary(n));
  }

  negotiation(id: string): NegotiationView | null {
    const n = this.world.market.negotiations.find((x) => x.id === id);
    const career = this.world.career.clubId;
    const club = career ? this.world.clubs[career] : undefined;
    if (!n || !club || !career) return null;
    const p = this.world.players[n.playerId] as Player;
    const move = this.world.market.pendingMoves.find((x) => x.playerId === p.id && x.toClubId === career);
    const roundsUsed = n.stage === 'club' ? n.clubRounds : n.playerRounds;
    return {
      ...this.summary(n),
      roundsLeft: n.stage === 'closed' ? 0 : MAX_ROUNDS - roundsUsed,
      sellerMood: n.sellerId ? this.mood(n.sellerPatience) : null,
      playerMood: this.mood(n.playerPatience),
      bid: n.bid,
      clubCounter: n.clubCounter,
      agreed: n.agreed,
      terms: n.terms,
      playerCounter: n.playerCounter,
      log: n.log,
      reference: {
        value: p.value,
        currentWage: p.contract?.wageWeekly ?? null,
        contractEnd: p.contract?.endDate ?? null,
        releaseClause: p.contract?.releaseClause ?? null,
        marketWage: expectedWeeklyWage(p.ability, club.reputation),
        stars: this.starsRange(p, this.ctx.market.knowledgeOf(p), 'ability'),
        joinsOn: move?.on ?? null,
        loanUntil: p.loan && p.clubId === career ? p.loan.until : null,
      },
      agent: n.kind === 'loan' ? null : this.ctx.agentOf(p),
      budget: {
        transfer: club.finances.transferBudget,
        wageRoom: cents(Math.max(0, club.finances.wageBudgetWeekly - this.ctx.market.wageBill(career))),
      },
    };
  }

  offers(): OfferView[] {
    return [...this.world.market.offers]
      .sort((a, b) => Number(a.status !== 'pending') - Number(b.status !== 'pending') || b.receivedOn - a.receivedOn)
      .slice(0, 40)
      .flatMap((o) => {
        const p = this.world.players[o.playerId];
        if (!p) return [];
        return [
          {
            id: o.id,
            player: { id: p.id, name: this.ctx.playerName(p), positions: p.positions, age: ageOn(p.birthDate, this.today), value: p.value },
            from: this.ctx.clubRef(o.fromClubId),
            kind: o.kind,
            bid: o.bid,
            receivedOn: o.receivedOn,
            expiresOn: o.expiresOn,
            status: o.status,
          },
        ];
      });
  }

  contracts(): ContractRow[] {
    const career = this.world.career.clubId;
    if (!career) return [];
    const players = Object.values(this.world.players).filter((p) => p.clubId === career || p.loan?.parentClubId === career);
    const incoming = this.world.market.pendingMoves.filter((x) => x.toClubId === career);
    const rows: ContractRow[] = players.map((p) => {
      const loan =
        p.loan && p.loan.parentClubId === career && p.clubId
          ? { direction: 'out' as const, club: this.ctx.clubRef(p.clubId), until: p.loan.until }
          : p.loan
            ? { direction: 'in' as const, club: this.ctx.clubRef(p.loan.parentClubId), until: p.loan.until }
            : null;
      const own = p.clubId === career && !p.loan;
      return {
        id: p.id,
        name: this.ctx.playerName(p),
        positions: p.positions,
        age: ageOn(p.birthDate, this.today),
        stars: this.ctx.starsFor(p.ability),
        morale: p.morale,
        wageWeekly: p.contract?.wageWeekly ?? ZERO,
        endDate: p.contract?.endDate ?? null,
        horizon: horizonOf(p.contract, this.today),
        releaseClause: p.contract?.releaseClause ?? null,
        value: p.value,
        starts: p.stats.starts,
        listing: this.world.market.listings[p.id] ?? null,
        loan,
        negotiationId: this.ctx.market.openNegotiationFor(p.id)?.id ?? null,
        releaseCost: own && p.contract ? releaseCost(p.contract, this.today) : null,
        incoming: null,
      };
    });
    for (const move of incoming) {
      const p = this.world.players[move.playerId];
      if (!p) continue;
      rows.push({
        id: p.id,
        name: this.ctx.playerName(p),
        positions: p.positions,
        age: ageOn(p.birthDate, this.today),
        stars: this.ctx.starsFor(p.ability),
        morale: p.morale,
        wageWeekly: move.contract.wageWeekly,
        endDate: move.contract.endDate,
        horizon: 'later',
        releaseClause: move.contract.releaseClause,
        value: p.value,
        starts: 0,
        listing: null,
        loan: null,
        negotiationId: null,
        releaseCost: null,
        incoming: move.on,
      });
    }
    return rows.sort((a, b) => (a.endDate ?? 0) - (b.endDate ?? 0));
  }

  transfers(clubId: string | undefined, limit = 100): TransferView[] {
    const out: TransferView[] = [];
    const list = this.world.market.transfers;
    for (let i = list.length - 1; i >= 0 && out.length < limit; i--) {
      const t = list[i];
      if (!t || t.kind === 'loanReturn') continue;
      if (clubId && t.fromClubId !== clubId && t.toClubId !== clubId) continue;
      const p = this.world.players[t.playerId];
      out.push({
        date: t.date,
        player: { id: t.playerId, name: p ? this.ctx.playerName(p) : t.playerId },
        from: t.fromClubId ? this.ctx.clubRef(t.fromClubId) : null,
        to: t.toClubId ? this.ctx.clubRef(t.toClubId) : null,
        kind: t.kind,
        fee: t.fee,
      });
    }
    return out;
  }

  scouting(): ScoutingView {
    const m = this.world.market;
    const missions = m.missions.flatMap((x) => {
      const p = this.world.players[x.playerId];
      if (!p) return [];
      return [
        {
          player: { id: p.id, name: this.ctx.playerName(p), positions: p.positions },
          club: p.clubId ? this.ctx.clubRef(p.clubId) : null,
          startedOn: x.startedOn,
          until: x.until,
        },
      ];
    });
    const career = this.world.career.clubId;
    const reports = Object.entries(m.knowledge)
      .filter(([, k]) => k >= FULL_KNOWLEDGE)
      .flatMap(([id]) => {
        const p = this.world.players[id];
        if (!p || p.clubId === career) return [];
        return [{ ...this.row(p), grade: this.grade(p, FULL_KNOWLEDGE) }];
      });
    return { missions, reports, maxMissions: MAX_MISSIONS, missionCost: cents(MISSION_COST_CENTS), missionDays: this.ctx.missionDays() };
  }
}
