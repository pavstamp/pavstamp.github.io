import { hashString } from '../core/rng';

/**
 * Scouting (GDD 5.6): o que o clube sabe de um jogador de fora. Atributos
 * aparecem em faixas ("12 a 16") que se estreitam com o conhecimento; o
 * valor real está sempre dentro da faixa, em posição fixa por jogador.
 */
export const FULL_KNOWLEDGE = 100;
/** Conhecimento ganho ao enfrentar um jogador (teto MATCH_KNOWLEDGE_CAP). */
export const MATCH_KNOWLEDGE = 20;
export const MATCH_KNOWLEDGE_CAP = 60;
export const MISSION_DAYS = 7;
export const MISSION_COST_CENTS = 300_000;
export const MAX_MISSIONS = 3;

export function rangeWidth(knowledge: number): number {
  if (knowledge >= FULL_KNOWLEDGE) return 0;
  if (knowledge >= 60) return 2;
  if (knowledge >= 30) return 4;
  return 6;
}

/** Faixa [lo, hi] que contém `value`, dentro de [min, max]. */
export function estimateRange(value: number, width: number, salt: string, min = 1, max = 20): readonly [number, number] {
  if (width <= 0) return [value, value];
  const offset = hashString(salt, 7) % (width + 1);
  let lo = Math.max(min, value - offset);
  let hi = lo + width;
  if (hi > max) {
    hi = max;
    lo = Math.max(min, hi - width);
  }
  return [lo, hi];
}

export type ScoutGrade = 'A' | 'B' | 'C' | 'D' | 'E';

/** Nota do relatório: o jogador comparado ao 11º melhor do seu elenco. */
export function scoutGrade(ability: number, benchmark: number): ScoutGrade {
  const d = ability - benchmark;
  if (d >= 15) return 'A';
  if (d >= 5) return 'B';
  if (d >= -5) return 'C';
  if (d >= -15) return 'D';
  return 'E';
}
