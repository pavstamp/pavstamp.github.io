import { describe, expect, it } from 'vitest';
import { gameDate } from '../core/gameDate';
import { SAVE_FORMAT_ID } from './saveFormat';
import { openSave } from './migrations';

describe('migração v1 → v2', () => {
  it('recria o mundo pela semente e avança até a data do save', () => {
    const v1 = {
      format: SAVE_FORMAT_ID,
      formatVersion: 1,
      world: { seed: 'antigo', rng: [1, 2, 3, 4], date: gameDate(2027, 5, 20), startDate: gameDate(2027, 1, 2), career: { clubId: null, daysPlayed: 138 } },
    };
    const result = openSave(v1);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.migratedFrom).toBe(1);
    const w = result.envelope.world;
    expect(w.date).toBe(gameDate(2027, 5, 20));
    expect(w.career.daysPlayed).toBe(138);
    expect(Object.keys(w.clubs)).toHaveLength(20);
    expect(w.fixtures.some((f) => f.score)).toBe(true);
    expect(w.fixtures.every((f) => (f.date <= w.date) === (f.score !== null))).toBe(true);
  });
});
