import { describe, expect, it } from 'vitest';
import { Engine, createWorld } from './engine';
import { gameDate, toIso } from './core/gameDate';

describe('Engine', () => {
  const world = () => createWorld({ seed: 'teste', startYear: 2027 });

  it('carreira nova começa em 2 de janeiro, desempregada', () => {
    const w = world();
    expect(w.date).toBe(gameDate(2027, 1, 2));
    expect(w.career.clubId).toBeNull();
    expect(new Engine(w).query('summary')).toEqual({
      date: w.date,
      career: { startDate: w.date, daysPlayed: 0 },
      club: null,
      nextCommitment: null,
      pending: {},
    });
  });

  it('advanceDays move a data e emite um evento por dia', () => {
    const engine = new Engine(world());
    const result = engine.execute({ type: 'advanceDays', days: 30 });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.events).toHaveLength(30);
    expect(toIso(engine.date)).toBe('2027-02-01');
    expect(engine.snapshot().career.daysPlayed).toBe(30);
  });

  it('continue avança até o próximo evento (na Fase 0, um dia)', () => {
    const engine = new Engine(world());
    engine.execute({ type: 'continue' });
    expect(toIso(engine.date)).toBe('2027-01-03');
  });

  it('recusa quantidades de dias inválidas sem mudar o estado', () => {
    const engine = new Engine(world());
    for (const days of [0, -1, 1.5, 367]) {
      expect(engine.execute({ type: 'advanceDays', days })).toEqual({ ok: false, error: { code: 'invalidDays' } });
    }
    expect(toIso(engine.date)).toBe('2027-01-02');
  });

  it('o motor não altera o objeto de mundo recebido', () => {
    const w = world();
    const engine = new Engine(w);
    engine.execute({ type: 'advanceDays', days: 5 });
    expect(w.date).toBe(gameDate(2027, 1, 2));
  });

  it('snapshot inclui o estado do gerador e é reproduzível', () => {
    const a = new Engine(world());
    const b = new Engine(world());
    expect(a.snapshot()).toEqual(b.snapshot());
  });
});
