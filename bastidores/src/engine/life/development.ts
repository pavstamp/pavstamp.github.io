import type { Rng } from '../core/rng';
import { ATTRIBUTE_KEYS, type AttributeKey } from '../data/schemas';
import { computeAbility, ROLE_WEIGHTS } from '../people/ability';
import type { Player } from '../state/world';

/**
 * Evolução semanal dos jogadores (GDD 8.3): idade, minutos, CT, técnico e
 * profissionalismo decidem a chance de um atributo subir; a partir dos 31
 * os físicos começam a cair. A habilidade nunca passa do potencial.
 */
export interface DevelopmentContext {
  readonly age: number;
  /** Fator do centro de treinamento (0,7 a 1,3). */
  readonly training: number;
  /** Foco do técnico na base (1 a 20); pesa até os 21 anos. */
  readonly youthFocus: number;
  /** Parte dos minutos possíveis que o jogador jogou (0 a 1). */
  readonly playtime: number;
}

/** Pontos de habilidade esperados por semana antes dos fatores. */
const GROWTH_RATE = 0.009;
/** Perda semanal por ano acima dos 30. */
const DECLINE_RATE = 0.04;
/** Uma subida de atributo vale ~2 pontos de habilidade. */
const POINTS_PER_STEP = 2;
const PHYSICAL: readonly AttributeKey[] = ['pace', 'stamina', 'strength'];

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

function ageGrowth(age: number): number {
  if (age <= 19) return 1.25;
  if (age <= 21) return 1;
  if (age <= 23) return 0.7;
  if (age <= 26) return 0.35;
  if (age <= 29) return 0.12;
  return 0;
}

/** Ganho esperado (pontos de habilidade) na semana. */
export function expectedGrowth(p: Pick<Player, 'ability' | 'potential' | 'personality'>, ctx: DevelopmentContext): number {
  const gap = p.potential - p.ability;
  if (gap <= 0) return 0;
  const coach = ctx.age <= 21 ? 0.85 + ctx.youthFocus / 40 : 1;
  const pro = 0.7 + p.personality.professionalism / 33;
  const minutes = 0.6 + 0.6 * clamp(ctx.playtime, 0, 1);
  return gap * GROWTH_RATE * ageGrowth(ctx.age) * ctx.training * coach * pro * minutes;
}

/** Perda esperada (pontos de habilidade) na semana. */
export function expectedDecline(p: Pick<Player, 'personality'>, age: number): number {
  if (age < 31) return 0;
  return DECLINE_RATE * (age - 30) * (1.3 - p.personality.professionalism / 40);
}

function weightedAttribute(rng: Rng, p: Player, physicalFirst: boolean): AttributeKey {
  const role = ROLE_WEIGHTS[p.positions[0] ?? 'CM'];
  const gk = p.positions[0] === 'GK';
  const items = ATTRIBUTE_KEYS.filter((k) => gk || (k !== 'handling' && k !== 'reflexes')).map(
    (k) => [k, (role[k] ?? 0) + 0.4 + (physicalFirst && PHYSICAL.includes(k) ? 4 : 0)] as const,
  );
  return rng.weighted(items);
}

export type DevelopmentChange = 'up' | 'down' | null;

/** Uma semana de treino para um jogador; muda atributos e habilidade no lugar. */
export function developWeek(rng: Rng, p: Player, ctx: DevelopmentContext): DevelopmentChange {
  const growth = expectedGrowth(p, ctx);
  const decline = expectedDecline(p, ctx.age);
  if (growth > 0 && rng.chance(Math.min(0.9, growth / POINTS_PER_STEP))) {
    const key = weightedAttribute(rng, p, false);
    if (p.attributes[key] >= 20) return null;
    p.attributes[key] += 1;
    const ability = computeAbility(p);
    if (ability > p.potential) {
      p.attributes[key] -= 1;
      return null;
    }
    p.ability = ability;
    return 'up';
  }
  if (decline > 0 && rng.chance(Math.min(0.9, decline / POINTS_PER_STEP))) {
    const key = weightedAttribute(rng, p, true);
    if (p.attributes[key] <= 1) return null;
    p.attributes[key] -= 1;
    p.ability = computeAbility(p);
    // Quem cai não volta a subir: o teto acompanha.
    p.potential = Math.max(p.ability, Math.min(p.potential, p.ability + 2));
    return 'down';
  }
  return null;
}
