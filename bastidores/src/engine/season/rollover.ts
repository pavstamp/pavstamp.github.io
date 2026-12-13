import { cents, type Cents } from '../core/money';

/**
 * Regras puras da virada de temporada (Fase 7): quem sobe, quem cai, como
 * muda a reputação dos clubes, quem se aposenta e o orçamento do ano novo.
 */

export interface LeagueTable {
  readonly id: string;
  readonly tier: number;
  readonly promotion: number;
  readonly relegation: number;
  /** Classificação final, do 1º ao último. */
  readonly order: readonly string[];
}

export type Movement = 'promoted' | 'relegated';

/**
 * Novos participantes de cada liga de um país. Entre divisões vizinhas sobem
 * e descem tantos clubes quanto o menor entre o rebaixamento de cima e o
 * acesso de baixo; a última divisão não rebaixa ninguém.
 */
export function applyMovements(leagues: readonly LeagueTable[]): { members: Map<string, string[]>; moved: Map<string, Movement> } {
  const sorted = [...leagues].sort((a, b) => a.tier - b.tier);
  const members = new Map(sorted.map((l) => [l.id, [...l.order]]));
  const moved = new Map<string, Movement>();
  for (let i = 0; i + 1 < sorted.length; i++) {
    const upper = sorted[i] as LeagueTable;
    const lower = sorted[i + 1] as LeagueTable;
    const n = Math.min(upper.relegation, lower.promotion, upper.order.length, lower.order.length);
    if (n <= 0) continue;
    const down = upper.order.slice(upper.order.length - n);
    const up = lower.order.slice(0, n);
    const top = members.get(upper.id) as string[];
    const bottom = members.get(lower.id) as string[];
    members.set(upper.id, [...top.filter((id) => !down.includes(id)), ...up]);
    members.set(lower.id, [...down, ...bottom.filter((id) => !up.includes(id))]);
    for (const id of down) moved.set(id, 'relegated');
    for (const id of up) moved.set(id, 'promoted');
  }
  return { members, moved };
}

/**
 * Reputação do clube depois da temporada: sobe quem termina acima do que a
 * reputação prometia, mais forte com acesso e queda. Entre 1 e 100.
 */
export function reputationAfter(rep: number, position: number, expectedPosition: number, teams: number, movement: Movement | null): number {
  const surprise = ((expectedPosition - position) / Math.max(1, teams)) * 6;
  const move = movement === 'promoted' ? 3 : movement === 'relegated' ? -4 : 0;
  const champion = position === 1 ? 1 : 0;
  return Math.max(1, Math.min(100, Math.round(rep + surprise + move + champion)));
}

/** Chance de aposentadoria na virada: a partir dos 33, menor para craques. */
export function retirementChance(age: number, ability: number): number {
  if (age < 33) return 0;
  const byAge = age >= 38 ? 0.95 : age >= 37 ? 0.8 : age >= 36 ? 0.6 : age >= 35 ? 0.42 : age >= 34 ? 0.25 : 0.1;
  return ability >= 150 ? byAge * 0.6 : byAge;
}

/** Elenco mínimo que a IA completa com jovens na virada. */
export const AI_SQUAD_TARGET = 24;
/** Idades dos jovens que sobem nos clubes da IA. */
export const REGEN_AGES = [17, 18, 19] as const;

/**
 * Verba de transferências da temporada nova: a base da reputação (a mesma
 * do início do mundo) mais uma fatia do caixa positivo. Arredondada a €100 mil.
 */
export function seasonBudget(baseCents: number, balance: Cents): Cents {
  const extra = Math.max(0, balance) * 0.15;
  return cents(Math.round((baseCents + extra) / 10_000_000) * 10_000_000);
}
