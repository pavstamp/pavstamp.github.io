import { cents, type Cents } from '../core/money';

/**
 * Salário e valor de mercado (GDD 8.3). Fórmulas exponenciais na habilidade,
 * ajustadas por idade, potencial, contrato e tamanho do clube/liga.
 * Valores em euros arredondados; resultado em centavos.
 */

/** Salário semanal pedido por um jogador, em centavos. */
export function expectedWeeklyWage(ability: number, clubReputation: number): Cents {
  const euros = 600 * Math.exp((ability - 80) / 18) * (0.75 + clubReputation / 200);
  return cents(roundTo(euros, euros < 10_000 ? 50 : 500) * 100);
}

export function ageValueFactor(age: number): number {
  if (age < 21) return 1.25;
  if (age <= 27) return 1;
  if (age <= 30) return 0.8;
  if (age <= 33) return 0.5;
  return 0.25;
}

export interface ValuationInput {
  readonly ability: number;
  readonly potential: number;
  readonly age: number;
  /** Anos restantes de contrato (0 = livre). */
  readonly contractYearsLeft: number;
  /** Peso da liga: 1 = Série A. */
  readonly leagueFactor?: number;
}

/** Valor de mercado em centavos, arredondado a €25 mil (ou €5 mil abaixo de €250 mil). */
export function marketValue({ ability, potential, age, contractYearsLeft, leagueFactor = 1 }: ValuationInput): Cents {
  const base = age < 23 ? (ability * 2 + potential) / 3 : ability;
  const contract = contractYearsLeft <= 0 ? 0.15 : contractYearsLeft < 1 ? 0.6 : contractYearsLeft < 2 ? 0.85 : 1;
  const euros = 30_000 * Math.exp((base - 80) / 14) * ageValueFactor(age) * contract * leagueFactor;
  return cents(roundTo(euros, euros < 250_000 ? 5_000 : 25_000) * 100);
}

function roundTo(value: number, step: number): number {
  return Math.max(step, Math.round(value / step) * step);
}
