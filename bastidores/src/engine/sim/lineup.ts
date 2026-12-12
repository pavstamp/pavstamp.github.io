import type { GameDate } from '../core/gameDate';
import type { Formation, Position } from '../data/schemas';
import { ageOn, positionalRating } from '../people/ability';
import type { Coach, Player } from '../state/world';

/** Funções de cada formação, do goleiro ao ataque. */
export const FORMATION_SLOTS: Readonly<Record<Formation, readonly Position[]>> = {
  '4-3-3': ['GK', 'RB', 'CB', 'CB', 'LB', 'DM', 'CM', 'CM', 'RW', 'ST', 'LW'],
  '4-4-2': ['GK', 'RB', 'CB', 'CB', 'LB', 'RW', 'CM', 'CM', 'LW', 'ST', 'ST'],
  '4-2-3-1': ['GK', 'RB', 'CB', 'CB', 'LB', 'DM', 'DM', 'RW', 'AM', 'LW', 'ST'],
  '3-5-2': ['GK', 'CB', 'CB', 'CB', 'RB', 'DM', 'CM', 'CM', 'LB', 'ST', 'ST'],
};

export const BENCH_SIZE = 9;
/** Abaixo desta condição física o técnico prefere poupar (GDD 8.2). */
export const ROTATION_THRESHOLD = 72;
/** Abaixo disto só joga se não houver mais ninguém. */
export const UNFIT_THRESHOLD = 50;

export interface LineupSlot {
  readonly playerId: string;
  readonly slot: Position;
}

export interface Lineup {
  readonly formation: Formation;
  readonly starters: readonly LineupSlot[];
  readonly bench: readonly string[];
}

export function isAvailable(player: Player, date: GameDate): boolean {
  return player.suspendedMatches === 0 && (!player.injury || player.injury.until <= date);
}

/** Peso extra para quem tem promessa de minutos do diretor. */
export const FAVORED_BONUS = 1.12;

/** Quanto o técnico valoriza o jogador numa função hoje. */
export function selectionScore(player: Player, slot: Position, coach: Coach | null, date: GameDate, favored = false): number {
  let score = positionalRating(player, slot);
  if (player.condition < UNFIT_THRESHOLD) score *= 0.5;
  else if (player.condition < ROTATION_THRESHOLD) score *= 0.75 + (player.condition / ROTATION_THRESHOLD) * 0.2;
  else score *= 0.97 + (player.condition / 100) * 0.03;
  score *= 0.97 + (player.morale / 100) * 0.06;
  // Técnico que gosta de base dá minutos a jovens (GDD 8.2).
  if (coach && coach.youthFocus >= 14 && ageOn(player.birthDate, date) <= 21) score *= 1.04;
  if (favored) score *= FAVORED_BONUS;
  return score;
}

/**
 * Escolha gulosa: preenche primeiro as funções mais exigentes (goleiro,
 * depois defesa, meio e ataque) com o melhor disponível para cada uma.
 */
export function pickLineup(squad: readonly Player[], coach: Coach | null, date: GameDate, favored?: ReadonlySet<string>): Lineup {
  const formation: Formation = coach?.formation ?? '4-3-3';
  const available = squad.filter((p) => isAvailable(p, date));
  const used = new Set<string>();
  const starters: LineupSlot[] = [];
  for (const slot of FORMATION_SLOTS[formation]) {
    let best: Player | null = null;
    let bestScore = -Infinity;
    for (const p of available) {
      if (used.has(p.id)) continue;
      const s = selectionScore(p, slot, coach, date, favored?.has(p.id) ?? false);
      if (s > bestScore) {
        bestScore = s;
        best = p;
      }
    }
    if (best) {
      used.add(best.id);
      starters.push({ playerId: best.id, slot });
    }
  }
  // Banco: um goleiro reserva e depois os melhores restantes.
  const rest = available.filter((p) => !used.has(p.id));
  const keeper = rest.filter((p) => p.positions[0] === 'GK').sort((a, b) => b.ability - a.ability)[0];
  const outfield = rest
    .filter((p) => p !== keeper)
    .sort((a, b) => b.ability * (b.condition / 100) - a.ability * (a.condition / 100))
    .slice(0, BENCH_SIZE - (keeper ? 1 : 0));
  const bench = [...(keeper ? [keeper.id] : []), ...outfield.map((p) => p.id)];
  return { formation, starters, bench };
}
