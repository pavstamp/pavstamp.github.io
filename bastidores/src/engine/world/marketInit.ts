import { cents } from '../core/money';
import { Rng } from '../core/rng';
import { generateFreeAgents } from '../people/generate';
import { PLAYABLE_NATIONS } from '../data/names';
import type { MarketState, Player, WorldState } from '../state/world';

export const FREE_AGENT_COUNT = 60;
/** Folga mínima do teto salarial sobre a folha inicial. */
export const WAGE_HEADROOM = 1.1;

export function emptyMarket(): MarketState {
  return { seq: 0, shortlist: [], listings: {}, negotiations: [], offers: [], transfers: [], installments: [], knowledge: {}, missions: [], pendingMoves: [] };
}

/**
 * Prepara o mercado de um mundo: teto salarial com folga sobre a folha,
 * jogadores livres e estado vazio. Usado ao criar o mundo e na migração
 * v2 → v3; o fluxo aleatório é derivado da semente, não do estado do jogo.
 */
export function initMarket(world: WorldState): void {
  const bills = new Map<string, number>();
  for (const p of Object.values(world.players)) {
    if (!p.clubId || !p.contract) continue;
    bills.set(p.clubId, (bills.get(p.clubId) ?? 0) + p.contract.wageWeekly);
  }
  for (const club of Object.values(world.clubs)) {
    const needed = Math.ceil(((bills.get(club.id) ?? 0) * WAGE_HEADROOM) / 100_000) * 100_000;
    club.finances.wageBudgetWeekly = cents(Math.max(club.finances.wageBudgetWeekly, needed));
  }
  let seq = Object.keys(world.players).reduce((max, id) => Math.max(max, Number(id.slice(1)) || 0), 0);
  const rng = Rng.fromSeed(`${world.seed}:free-agents`);
  const real = (world as { dataset?: string }).dataset === 'real';
  for (const p of generateFreeAgents(rng, world.date, () => `p${++seq}`, FREE_AGENT_COUNT * (real ? 3 : 1), real ? PLAYABLE_NATIONS : undefined)) world.players[p.id] = p;
  for (const p of Object.values(world.players) as Player[]) {
    p.loan ??= null;
    p.sellOn ??= null;
  }
  world.market = emptyMarket();
}
