import { addDays, type GameDate } from '../core/gameDate';
import { cents, type Cents } from '../core/money';
import type { Rng } from '../core/rng';
import { FORMATIONS, type Formation } from '../data/schemas';
import { NAME_POOLS } from '../data/names';
import { expectedWeeklyWage } from '../market/valuation';
import { daysLeft } from '../market/contracts';
import { COACH_STYLES, type Coach, type CoachStyle } from '../state/world';

/**
 * Técnicos (GDD 5.3): perfil, mercado de técnicos livres, multas, interino
 * e entrevista. O diretor contrata, cobra e demite; quem escala é o técnico.
 */
export const FREE_COACH_COUNT = 14;
/** Multa ao demitir: metade dos salários até o fim do contrato. */
export const COACH_RELEASE_SHARE = 0.5;
/** Tirar um técnico empregado de outro clube custa este número de semanas de salário. */
export const COACH_BUYOUT_WEEKS = 26;
/** Entrevista vale por duas semanas. */
export const INTERVIEW_DAYS = 14;
/** Interesse mínimo, depois da entrevista, para aceitar o cargo. */
export const ACCEPT_INTEREST = 50;
/** Aceita salário até este tanto abaixo do pedido. */
export const COACH_WAGE_FLOOR = 0.9;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Estilo e rigidez: traços que a Fase 1 não gerava. */
export function coachTraits(rng: Rng): { style: CoachStyle; rigidity: number } {
  return { style: rng.pick(COACH_STYLES), rigidity: rng.int(3, 18) };
}

/** Salário semanal que o técnico pede, pela reputação dele. */
export function coachDemand(coach: Pick<Coach, 'reputation' | 'quality'>): Cents {
  return expectedWeeklyWage(90 + coach.reputation * 0.6 + coach.quality * 1.5, coach.reputation);
}

/** Multa para demitir: metade dos salários restantes. */
export function coachReleaseCost(coach: Pick<Coach, 'contract'>, today: GameDate): Cents {
  if (!coach.contract) return cents(0);
  const weeks = Math.ceil(daysLeft(coach.contract, today) / 7);
  return cents(Math.round(weeks * coach.contract.wageWeekly * COACH_RELEASE_SHARE));
}

/** Quanto o clube atual cobra para liberar um técnico empregado. */
export function coachBuyout(coach: Pick<Coach, 'contract' | 'clubId'>): Cents {
  if (!coach.clubId || !coach.contract) return cents(0);
  return cents(coach.contract.wageWeekly * COACH_BUYOUT_WEEKS);
}

export function generateFreeCoach(rng: Rng, id: string, today: GameDate): Coach {
  const nationality = rng.chance(0.8) ? 'BRA' : rng.pick(['ARG', 'URU', 'POR'] as const);
  const pool = NAME_POOLS[nationality === 'POR' ? 'BRA' : nationality] ?? NAME_POOLS['BRA']!;
  const age = rng.int(36, 68);
  const reputation = rng.int(25, 78);
  const formation: Formation = rng.weighted(FORMATIONS.map((f, i) => [f, [4, 3, 4, 1][i] ?? 1] as const));
  return {
    id,
    firstName: rng.pick(pool.first),
    lastName: rng.pick(pool.last),
    birthDate: addDays(today, -(age * 365 + rng.int(0, 364))),
    nationality,
    formation,
    quality: clamp(Math.round(rng.normal(5 + reputation / 10, 2)), 4, 18),
    youthFocus: rng.int(3, 18),
    temperament: rng.int(3, 18),
    ...coachTraits(rng),
    reputation,
    clubId: null,
    contract: null,
    interim: false,
  };
}

/** Interino: o auxiliar (nível dele vira qualidade) ou o técnico da base. */
export function interimCoach(
  id: string,
  source: { readonly firstName: string; readonly lastName: string; readonly birthDate: GameDate; readonly nationality: string },
  kind: 'assistant' | 'youth',
  level: number,
  formation: Formation,
  clubId: string,
): Coach {
  return {
    id,
    firstName: source.firstName,
    lastName: source.lastName,
    birthDate: source.birthDate,
    nationality: source.nationality,
    formation,
    quality: clamp(kind === 'assistant' ? level : 6, 3, 14),
    youthFocus: kind === 'youth' ? 18 : 10,
    temperament: 8,
    rigidity: 6,
    style: 'possession',
    reputation: 15,
    clubId,
    contract: null,
    interim: true,
  };
}

/**
 * Pontos de afinidade de cada resposta da entrevista com o perfil do
 * técnico (GDD 5.3: projeto, elenco e metas).
 */
export const INTERVIEW_STEPS = [
  ['title', 'develop', 'rebuild'],
  ['trust', 'reinforce', 'youth'],
  ['demand', 'patience', 'shared'],
] as const;

export function interviewFit(coach: Pick<Coach, 'reputation' | 'youthFocus' | 'temperament' | 'rigidity'>, step: number, answer: string): number {
  const youth = coach.youthFocus >= 12;
  const fiery = coach.temperament >= 12;
  const rigid = coach.rigidity >= 12;
  const table: Record<string, number> = {
    // Projeto
    title: coach.reputation >= 60 ? 10 : 2,
    develop: youth ? 10 : 3,
    rebuild: fiery ? 0 : 8,
    // Elenco
    trust: rigid ? 2 : 7,
    reinforce: rigid ? 10 : 5,
    youth: youth ? 10 : -2,
    // Metas
    demand: fiery ? 8 : -2,
    patience: fiery ? 3 : 8,
    shared: 5,
  };
  const valid = (INTERVIEW_STEPS[step] as readonly string[] | undefined)?.includes(answer);
  return valid ? (table[answer] ?? 0) : 0;
}

/** Interesse final: reputação do clube perto da dele e boa entrevista. */
export function interviewInterest(coachReputation: number, clubReputation: number, fit: number): number {
  return Math.round(clamp(40 + (clubReputation - coachReputation) * 0.6 + fit, 0, 100));
}
