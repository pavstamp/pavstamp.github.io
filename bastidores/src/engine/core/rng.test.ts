import { describe, expect, it } from 'vitest';
import { Rng } from './rng';

describe('Rng com semente', () => {
  it('mesma semente, mesma sequência', () => {
    const a = Rng.fromSeed('carreira-1');
    const b = Rng.fromSeed('carreira-1');
    for (let i = 0; i < 1_000; i++) expect(a.nextUint32()).toBe(b.nextUint32());
  });

  it('sementes diferentes divergem', () => {
    const a = Rng.fromSeed('a');
    const b = Rng.fromSeed('b');
    const same = Array.from({ length: 50 }, () => a.nextUint32() === b.nextUint32()).filter(Boolean).length;
    expect(same).toBeLessThan(2);
  });

  it('o estado salvo retoma exatamente de onde parou', () => {
    const a = Rng.fromSeed('save');
    for (let i = 0; i < 37; i++) a.next();
    const restored = new Rng(JSON.parse(JSON.stringify(a.state)));
    for (let i = 0; i < 100; i++) expect(restored.next()).toBe(a.next());
  });

  it('int respeita os limites e cobre todos os valores', () => {
    const rng = Rng.fromSeed('int');
    const seen = new Set<number>();
    for (let i = 0; i < 5_000; i++) {
      const v = rng.int(1, 6);
      expect(v).toBeGreaterThanOrEqual(1);
      expect(v).toBeLessThanOrEqual(6);
      seen.add(v);
    }
    expect(seen.size).toBe(6);
    expect(() => rng.int(3, 1)).toThrow(RangeError);
  });

  it('next fica em [0, 1) com média perto de 0,5', () => {
    const rng = Rng.fromSeed('uniforme');
    let sum = 0;
    const n = 20_000;
    for (let i = 0; i < n; i++) {
      const v = rng.next();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
      sum += v;
    }
    expect(sum / n).toBeCloseTo(0.5, 1);
  });

  it('poisson tem média próxima de lambda', () => {
    const rng = Rng.fromSeed('poisson');
    const n = 20_000;
    let sum = 0;
    for (let i = 0; i < n; i++) sum += rng.poisson(1.3);
    expect(sum / n).toBeGreaterThan(1.25);
    expect(sum / n).toBeLessThan(1.35);
  });

  it('normal tem média e desvio esperados', () => {
    const rng = Rng.fromSeed('normal');
    const n = 20_000;
    const values = Array.from({ length: n }, () => rng.normal(10, 2));
    const mean = values.reduce((a, b) => a + b, 0) / n;
    const sd = Math.sqrt(values.reduce((a, b) => a + (b - mean) ** 2, 0) / n);
    expect(mean).toBeCloseTo(10, 1);
    expect(sd).toBeGreaterThan(1.9);
    expect(sd).toBeLessThan(2.1);
  });

  it('weighted respeita os pesos', () => {
    const rng = Rng.fromSeed('peso');
    let heavy = 0;
    for (let i = 0; i < 10_000; i++) if (rng.weighted([['a', 9], ['b', 1]] as const) === 'a') heavy++;
    expect(heavy / 10_000).toBeGreaterThan(0.87);
    expect(heavy / 10_000).toBeLessThan(0.93);
    expect(() => rng.weighted([['a', 0]] as const)).toThrow(RangeError);
  });

  it('shuffle mantém os elementos e não muda a entrada', () => {
    const rng = Rng.fromSeed('shuffle');
    const input = [1, 2, 3, 4, 5, 6, 7, 8];
    const out = rng.shuffle(input);
    expect(out.slice().sort()).toEqual(input);
    expect(input).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it('fork é determinístico', () => {
    const a = Rng.fromSeed('fork').fork('partida');
    const b = Rng.fromSeed('fork').fork('partida');
    expect(a.next()).toBe(b.next());
  });
});
