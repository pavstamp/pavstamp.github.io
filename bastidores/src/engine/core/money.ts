/**
 * Dinheiro: sempre centavos de euro, inteiros. Nenhuma operação devolve
 * fração de centavo; arredondamentos são explícitos e documentados.
 */
export type Cents = number & { readonly __brand: 'Cents' };

export function cents(value: number): Cents {
  if (!Number.isSafeInteger(value)) throw new RangeError(`cents must be a safe integer, got ${value}`);
  return value as Cents;
}

export const ZERO = 0 as Cents;

/** Converte euros (aceita fração com até 2 casas) para centavos. */
export function euros(value: number): Cents {
  return cents(roundHalfAwayFromZero(value * 100));
}

export function thousands(value: number): Cents {
  return euros(value * 1_000);
}

export function millions(value: number): Cents {
  return euros(value * 1_000_000);
}

export function add(...values: readonly Cents[]): Cents {
  let total = 0;
  for (const v of values) total += v;
  return cents(total);
}

export function sub(a: Cents, b: Cents): Cents {
  return cents(a - b);
}

export function negate(a: Cents): Cents {
  return cents(-a);
}

/** Multiplica por um fator real e arredonda para o centavo mais próximo. */
export function scale(a: Cents, factor: number): Cents {
  return cents(roundHalfAwayFromZero(a * factor));
}

/** Percentual em pontos-base (1% = 100 bp), para evitar frações em regras. */
export function percentBp(a: Cents, basisPoints: number): Cents {
  if (!Number.isInteger(basisPoints)) throw new RangeError('basis points must be an integer');
  return cents(roundHalfAwayFromZero((a * basisPoints) / 10_000));
}

/**
 * Divide um valor em N parcelas inteiras cuja soma é exatamente o total.
 * Os centavos que sobram vão para as primeiras parcelas.
 */
export function splitInstallments(total: Cents, count: number): Cents[] {
  if (!Number.isInteger(count) || count < 1) throw new RangeError('count must be a positive integer');
  const sign = total < 0 ? -1 : 1;
  const abs = Math.abs(total);
  const base = Math.floor(abs / count);
  const rest = abs - base * count;
  return Array.from({ length: count }, (_, i) => cents(sign * (base + (i < rest ? 1 : 0))));
}

/** Salário semanal → anual (52 semanas), usado em folha e contratos. */
export function weeklyToYearly(weekly: Cents): Cents {
  return cents(weekly * 52);
}

export function roundHalfAwayFromZero(value: number): number {
  const r = Math.sign(value) * Math.round(Math.abs(value));
  return r === 0 ? 0 : r; // evita -0
}

export function isCents(value: unknown): value is Cents {
  return typeof value === 'number' && Number.isSafeInteger(value);
}
