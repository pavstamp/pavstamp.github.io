import { cents, type Cents } from '../core/money';
import type { Rng } from '../core/rng';
import { FACILITY_KINDS, type Club, type Facilities, type FacilityKind, type WorkKind } from '../state/world';

/**
 * Estrutura do clube (GDD 7.4): níveis de 1 a 5 e o que cada um muda no
 * jogo. Obras custam, demoram e passam pelo conselho acima de um valor.
 */
export const MAX_LEVEL = 5;
/** Obras simultâneas por clube. */
export const MAX_WORKS = 2;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Níveis iniciais pela reputação do clube; o estádio também pela capacidade. */
export function initialFacilities(rng: Rng, club: Club): Facilities {
  const base = 1 + club.reputation / 24;
  const roll = (extra = 0) => clamp(Math.round(base + extra + rng.normal(0, 0.55)), 1, MAX_LEVEL);
  const out = {} as Record<FacilityKind, number>;
  for (const kind of FACILITY_KINDS) out[kind] = roll();
  out.stadium = roll(club.stadium.capacity >= 50_000 ? 0.5 : club.stadium.capacity < 15_000 ? -0.7 : 0);
  return out as Facilities;
}

/** Evolução dos jogadores (centro de treinamento): 0,7 a 1,3. */
export function developmentFactor(f: Facilities | undefined): number {
  return 0.7 + 0.15 * ((f?.training ?? 3) - 1);
}

/** Duração das lesões (departamento médico): 1,12 a 0,88. */
export function injuryFactor(f: Facilities | undefined): number {
  return 1.12 - 0.06 * ((f?.medical ?? 3) - 1);
}

/** Qualidade da geração da base: pontos de potencial a mais (ou a menos). */
export function youthQuality(f: Facilities | undefined): number {
  return ((f?.youth ?? 3) - 3) * 7;
}

/** Conhecimento ganho vendo jogos (análise e dados): 0,85 a 1,15. */
export function analysisFactor(f: Facilities | undefined): number {
  return 0.85 + 0.075 * ((f?.analysis ?? 3) - 1);
}

/** Procura por ingressos (conforto do estádio): 0,94 a 1,06. */
export function comfortFactor(f: Facilities | undefined): number {
  return 0.94 + 0.03 * ((f?.stadium ?? 3) - 1);
}

/** Interesse de reforços pelo CT: −4 a +4 pontos. */
export function attraction(f: Facilities | undefined): number {
  return ((f?.training ?? 3) - 3) * 2;
}

/** Custo base (euros) de cada nível; o total escala com o quadrado do nível. */
const LEVEL_COST_EUR: Readonly<Record<FacilityKind, number>> = {
  training: 1_500_000,
  medical: 600_000,
  youth: 900_000,
  analysis: 400_000,
  stadium: 2_000_000,
};
/** Meses de obra: fixo + por nível. */
const LEVEL_MONTHS: Readonly<Record<FacilityKind, readonly [number, number]>> = {
  training: [4, 2],
  medical: [2, 1],
  youth: [3, 1],
  analysis: [2, 1],
  stadium: [6, 2],
};
export const EXPANSION_SEAT_EUR = 3_000;
export const EXPANSION_MONTHS = 18;
export const EXPANSION_MIN_SEATS = 2_000;

/** Clubes grandes pagam mais pelo mesmo nível (padrão de obra, mão de obra). */
export function costScale(reputation: number): number {
  return 0.25 + (reputation / 100) ** 2 * 1.5;
}

export interface WorkQuote {
  readonly kind: WorkKind;
  /** Nível depois da obra (ampliação: o atual). */
  readonly toLevel: number;
  readonly totalCost: Cents;
  readonly months: number;
  readonly seats: number;
}

/** Orçamento de uma obra; nulo se a estrutura já está no máximo. */
export function quoteWork(club: Club, f: Facilities, kind: WorkKind): WorkQuote | null {
  const scale = costScale(club.reputation);
  if (kind === 'expansion') {
    const seats = Math.max(EXPANSION_MIN_SEATS, Math.round(club.stadium.capacity * 0.1 / 500) * 500);
    return { kind, toLevel: f.stadium, totalCost: roundCost(seats * EXPANSION_SEAT_EUR * scale), months: EXPANSION_MONTHS, seats };
  }
  const to = f[kind] + 1;
  if (to > MAX_LEVEL) return null;
  const [fixed, per] = LEVEL_MONTHS[kind];
  return { kind, toLevel: to, totalCost: roundCost(LEVEL_COST_EUR[kind] * to * to * scale), months: fixed + per * to, seats: 0 };
}

/** Arredonda a € 10 mil. */
function roundCost(euros: number): Cents {
  return cents(Math.round(euros / 10_000) * 10_000 * 100);
}
