import { addDays, toIso, type GameDate } from '../core/gameDate';
import type { Rng } from '../core/rng';
import { NAME_POOLS, SQUAD_NATIONALITIES, BRA_SQUAD_NATIONALITIES } from '../data/names';
import type { Position, SquadPlayerFile } from '../data/schemas';
import { ageOn } from '../people/ability';
import type { Club, Facilities, Youth } from '../state/world';
import { youthQuality } from './facilities';

/**
 * Categorias de base (GDD 7.5): uma geração por ano, crescimento mensal,
 * a vitrine da Copinha no Brasil e o risco de perder jovens de graça para a
 * Europa antes do primeiro contrato profissional.
 */
export const INTAKE_MIN = 6;
export const INTAKE_MAX = 9;
/** Contrato profissional a partir dos 16 anos. */
export const PRO_AGE = 16;
/** Quem chega aos 20 sem ser promovido é dispensado. */
export const RELEASE_AGE = 20;
/** Jovens com este potencial chamam a atenção de fora. */
export const WATCH_POTENTIAL = 125;
export const WATCH_CHANCE = 0.08;
export const POACH_CHANCE = 0.25;
/** Anos do primeiro contrato profissional. */
export const PRO_YEARS = 3;
const POSITIONS: readonly (readonly [Position, number])[] = [
  ['GK', 1],
  ['CB', 2],
  ['RB', 1],
  ['LB', 1],
  ['DM', 1],
  ['CM', 2],
  ['AM', 1],
  ['RW', 1],
  ['LW', 1],
  ['ST', 2],
];

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export interface YouthContext {
  readonly rng: Rng;
  readonly today: GameDate;
  readonly club: Club;
  readonly facilities: Facilities | undefined;
  readonly season: number;
  readonly nextId: () => string;
}

/** Um jovem novo, de `minAge` a `maxAge` anos. */
export function generateYouth(ctx: YouthContext, minAge = 15, maxAge = 17): Youth {
  const { rng, club } = ctx;
  const nationality = rng.chance(0.92) ? club.nation : rng.weighted(SQUAD_NATIONALITIES[club.nation] ?? BRA_SQUAD_NATIONALITIES);
  const pool = NAME_POOLS[nationality] ?? NAME_POOLS['BRA']!;
  const age = rng.int(minAge, maxAge);
  const position = rng.weighted(POSITIONS);
  const potential = clamp(Math.round(rng.normal(88 + club.reputation * 0.55 + youthQuality(ctx.facilities), 17)), 55, 195);
  const ability = clamp(Math.round(potential * rng.range(0.36, 0.5) + (age - 15) * 6), 25, potential);
  return {
    id: ctx.nextId(),
    firstName: rng.pick(pool.first),
    lastName: rng.pick(pool.last),
    birthDate: addDays(ctx.today, -(age * 365 + rng.int(0, 364))),
    nationality,
    position,
    foot: position === 'LB' || position === 'LW' ? 'left' : rng.weighted([['right', 75], ['left', 18], ['both', 7]] as const),
    ability,
    potential,
    professionalism: rng.int(4, 19),
    intake: ctx.season,
    highlight: false,
    watchedBy: null,
  };
}

export function generateIntake(ctx: YouthContext): Youth[] {
  const n = ctx.rng.int(INTAKE_MIN, INTAKE_MAX);
  return Array.from({ length: n }, () => generateYouth(ctx));
}

/** Base inicial do clube: três gerações, de 15 a 19 anos. */
export function initialAcademy(ctx: YouthContext): Youth[] {
  const out: Youth[] = [];
  for (const [min, max] of [
    [15, 16],
    [16, 17],
    [17, 19],
  ] as const) {
    const n = ctx.rng.int(4, 6);
    for (let i = 0; i < n; i++) out.push(generateYouth({ ...ctx, season: ctx.season - (max - 15) }, min, max));
  }
  return out;
}

/** Um mês de treino na base: aproxima a habilidade do potencial. */
export function growYouth(rng: Rng, y: Youth, today: GameDate, facilityFactor: number): void {
  const gap = y.potential - y.ability;
  if (gap <= 0) return;
  const age = ageOn(y.birthDate, today);
  const rate = (age <= 17 ? 0.04 : 0.03) * facilityFactor * (0.7 + y.professionalism / 33);
  y.ability = Math.min(y.potential, y.ability + Math.max(0, Math.round(gap * rate + rng.normal(0, 0.6))));
}

/** Força da base para a Copinha: média dos 11 melhores. */
export function academyStrength(youths: readonly Youth[]): number {
  const best = [...youths].sort((a, b) => b.ability - a.ability).slice(0, 11);
  return best.length ? best.reduce((s, y) => s + y.ability, 0) / best.length : 0;
}

/** Fase alcançada na Copinha (1 = grupos, 7 = campeão), pela força e pela sorte. */
export function showcaseStage(rng: Rng, strength: number): number {
  let stage = 1;
  // Cada fase passa com chance que cresce com a força da base (~95 vence quase tudo).
  const p = clamp(0.25 + (strength - 70) / 50, 0.15, 0.9);
  while (stage < 7 && rng.chance(p)) stage++;
  return stage;
}

/** Ficha para virar jogador profissional (mesmo gerador dos elencos reais). */
export function youthFile(y: Youth, clubId: string, contractEnd: GameDate): SquadPlayerFile {
  return {
    id: y.id,
    clubId,
    firstName: y.firstName,
    lastName: y.lastName,
    birthDate: toIso(y.birthDate),
    nationality: y.nationality,
    position: y.position,
    foot: y.foot,
    contractEnd: toIso(contractEnd),
    ability: y.ability,
    potential: y.potential,
  };
}
