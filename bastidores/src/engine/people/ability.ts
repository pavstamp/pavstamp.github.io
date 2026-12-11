import type { GameDate } from '../core/gameDate';
import { toYmd } from '../core/gameDate';
import type { Attributes, AttributeKey, Position } from '../data/schemas';

/**
 * Peso de cada atributo por função em campo. A nota posicional (1 a 20) é a
 * média ponderada; a habilidade atual (1 a 200) é a melhor nota × 10.
 */
export const ROLE_WEIGHTS: Readonly<Record<Position, Partial<Record<AttributeKey, number>>>> = {
  GK: { handling: 5, reflexes: 5, positioning: 3, composure: 2, strength: 1, passing: 1 },
  CB: { tackling: 5, heading: 4, positioning: 4, strength: 3, pace: 2, composure: 2, passing: 1 },
  RB: { tackling: 3, pace: 4, crossing: 3, stamina: 3, positioning: 3, workRate: 2, passing: 2 },
  LB: { tackling: 3, pace: 4, crossing: 3, stamina: 3, positioning: 3, workRate: 2, passing: 2 },
  DM: { tackling: 4, positioning: 4, passing: 3, workRate: 3, stamina: 2, strength: 2, composure: 2 },
  CM: { passing: 4, vision: 3, workRate: 3, stamina: 3, tackling: 2, composure: 2, dribbling: 2 },
  AM: { vision: 4, passing: 4, dribbling: 4, finishing: 3, composure: 3, pace: 1 },
  RW: { pace: 4, dribbling: 4, crossing: 3, finishing: 2, vision: 2, stamina: 2 },
  LW: { pace: 4, dribbling: 4, crossing: 3, finishing: 2, vision: 2, stamina: 2 },
  ST: { finishing: 5, composure: 3, heading: 3, pace: 3, dribbling: 2, strength: 2, positioning: 2 },
};

/** Posições próximas: jogar nelas rende quase tanto quanto na de origem. */
const NEIGHBOURS: Readonly<Record<Position, readonly Position[]>> = {
  GK: [],
  CB: ['DM'],
  RB: ['LB', 'RW', 'CB'],
  LB: ['RB', 'LW', 'CB'],
  DM: ['CB', 'CM'],
  CM: ['DM', 'AM'],
  AM: ['CM', 'RW', 'LW', 'ST'],
  RW: ['LW', 'AM', 'RB'],
  LW: ['RW', 'AM', 'LB'],
  ST: ['AM', 'RW', 'LW'],
};

export function roleRating(attributes: Attributes, role: Position): number {
  const weights = ROLE_WEIGHTS[role];
  let sum = 0;
  let total = 0;
  for (const [key, w] of Object.entries(weights) as [AttributeKey, number][]) {
    sum += attributes[key] * w;
    total += w;
  }
  return sum / total;
}

/** Fator de familiaridade com a posição (1 = de origem). */
export function familiarity(positions: readonly Position[], role: Position): number {
  if (positions[0] === role) return 1;
  if (positions.includes(role)) return 0.96;
  if (role === 'GK' || positions[0] === 'GK') return 0.3;
  if (positions.some((p) => NEIGHBOURS[p].includes(role))) return 0.84;
  return 0.6;
}

/** Nota efetiva do jogador numa função (1 a 20). */
export function positionalRating(player: { attributes: Attributes; positions: readonly Position[] }, role: Position): number {
  return roleRating(player.attributes, role) * familiarity(player.positions, role);
}

export function computeAbility(player: { attributes: Attributes; positions: readonly Position[] }): number {
  const primary = player.positions[0] ?? 'CM';
  return Math.max(1, Math.min(200, Math.round(roleRating(player.attributes, primary) * 10)));
}

export function ageOn(birthDate: GameDate, on: GameDate): number {
  const b = toYmd(birthDate);
  const d = toYmd(on);
  return d.year - b.year - (d.month < b.month || (d.month === b.month && d.day < b.day) ? 1 : 0);
}

/** Setor do campo para cores e agrupamento (GDD 10.1). */
export function sectorOf(position: Position): 'GK' | 'DF' | 'MF' | 'FW' {
  switch (position) {
    case 'GK':
      return 'GK';
    case 'CB':
    case 'RB':
    case 'LB':
      return 'DF';
    case 'DM':
    case 'CM':
    case 'AM':
      return 'MF';
    default:
      return 'FW';
  }
}
