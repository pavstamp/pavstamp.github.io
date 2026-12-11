import { describe, expect, it } from 'vitest';
import { add, cents, euros, millions, percentBp, scale, splitInstallments, sub, thousands, weeklyToYearly } from './money';

describe('dinheiro em centavos', () => {
  it('converte euros, milhares e milhões para centavos inteiros', () => {
    expect(euros(12.5)).toBe(1250);
    expect(thousands(42)).toBe(4_200_000);
    expect(millions(18.4)).toBe(1_840_000_000);
    expect(euros(0.1 + 0.2)).toBe(30); // sem erro de ponto flutuante
  });

  it('recusa valores não inteiros', () => {
    expect(() => cents(10.5)).toThrow(RangeError);
    expect(() => cents(Number.MAX_SAFE_INTEGER + 2)).toThrow(RangeError);
  });

  it('soma e subtrai', () => {
    expect(add(cents(100), cents(250), cents(-50))).toBe(300);
    expect(sub(cents(100), cents(250))).toBe(-150);
  });

  it('percentual em pontos-base arredonda meio para longe do zero', () => {
    expect(percentBp(cents(1_000), 2_000)).toBe(200); // 20%
    expect(percentBp(cents(5), 5_000)).toBe(3); // 2,5 → 3
    expect(percentBp(cents(-5), 5_000)).toBe(-3);
    expect(() => percentBp(cents(5), 12.5)).toThrow(RangeError);
  });

  it('escala por fator real', () => {
    expect(scale(cents(1_000), 1.35)).toBe(1_350);
    expect(scale(cents(1), 0.5)).toBe(1);
  });

  it('parcelas somam exatamente o total', () => {
    const parts = splitInstallments(cents(1_000_001), 3);
    expect(parts).toEqual([333_334, 333_334, 333_333]);
    expect(parts.reduce((a, b) => a + b, 0)).toBe(1_000_001);
    expect(splitInstallments(cents(-10), 4)).toEqual([-3, -3, -2, -2]);
    expect(() => splitInstallments(cents(10), 0)).toThrow(RangeError);
  });

  it('salário semanal para anual', () => {
    expect(weeklyToYearly(thousands(42))).toBe(52 * 4_200_000);
  });
});
