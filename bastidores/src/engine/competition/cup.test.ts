import { describe, expect, it } from 'vitest';
import { Rng } from '../core/rng';
import { addDays, gameDate, weekday } from '../core/gameDate';
import type { CalendarTemplate } from '../data/schemas';
import type { Competition, Fixture } from '../state/world';
import { advanceCup, bracketSize, byesFor, cupChampion, cupRoundDates, cupRounds, drawFirstRound, roundKey, shootout, teamsInRound, winnerOf } from './cup';

const ids = (n: number) => Array.from({ length: n }, (_, i) => `c${i + 1}`);

function cup(n: number, byes: string[] = []): Competition {
  return {
    id: 'copa',
    name: 'Copa',
    shortName: 'COP',
    nation: 'BRA',
    type: 'cup',
    tier: 1,
    season: 2027,
    clubIds: ids(n),
    points: { win: 3, draw: 1, loss: 0 },
    tiebreakers: [],
    promotion: 0,
    relegation: 0,
    simParamsId: 'sim',
    rounds: cupRounds(n),
    roundDates: Array.from({ length: cupRounds(n) }, (_, r) => addDays(gameDate(2027, 3, 3), r * 14)),
    byes,
  };
}

const play = (f: Fixture, score: [number, number], penalties: [number, number] | null = null): Fixture => ({ ...f, score, penalties });

describe('copas: chave', () => {
  it('a chave é a próxima potência de dois', () => {
    expect([2, 3, 16, 17, 60, 64, 92].map(bracketSize)).toEqual([2, 4, 16, 32, 64, 64, 128]);
    expect(cupRounds(60)).toBe(6);
    expect(teamsInRound(60, 1)).toBe(64);
    expect(teamsInRound(60, 6)).toBe(2);
  });

  it('nomeia as fases pelo número de clubes vivos', () => {
    expect([1, 2, 3, 4, 5, 6].map((r) => roundKey(60, r))).toEqual(['last64', 'last32', 'last16', 'quarter', 'semi', 'final']);
  });

  it('folgas vão para os de maior reputação', () => {
    const rep: Record<string, number> = { a: 50, b: 90, c: 70, d: 10, e: 80 };
    // 5 inscritos → chave de 8 → 3 folgas.
    expect(byesFor(Object.keys(rep), (id) => rep[id]!)).toEqual(['b', 'e', 'c']);
    expect(byesFor(ids(16), () => 50)).toEqual([]);
  });
});

describe('copas: datas', () => {
  const template: CalendarTemplate = { id: 'copa', firstRoundOnOrAfter: '03-01', midweekRoundWeeks: [], breakWeeks: [], transferWindows: [], roundWeeks: [0, 2, 4] };

  it('fases caem na quarta e fogem de dias com jogos', () => {
    const free = cupRoundDates(template, 2027, 3, () => false);
    expect(free.every((d) => weekday(d) === 3)).toBe(true);
    const blocked = free[1]!;
    const dates = cupRoundDates(template, 2027, 3, (d) => d === blocked);
    expect(dates[1]).toBe(addDays(blocked, 7));
    expect(dates[2]! - dates[1]!).toBeGreaterThanOrEqual(7);
  });

  it('recusa modelos com menos semanas que fases', () => {
    expect(() => cupRoundDates(template, 2027, 4, () => false)).toThrow(/faltam semanas/);
  });
});

describe('copas: jogos', () => {
  it('vencedor por placar ou pênaltis', () => {
    const f: Fixture = { id: 'x', competitionId: 'copa', round: 1, date: 0 as never, homeId: 'a', awayId: 'b', score: null, penalties: null };
    expect(winnerOf(f)).toBeNull();
    expect(winnerOf(play(f, [2, 1]))).toBe('a');
    expect(winnerOf(play(f, [0, 3]))).toBe('b');
    expect(winnerOf(play(f, [1, 1]))).toBeNull();
    expect(winnerOf(play(f, [1, 1], [3, 4]))).toBe('b');
  });

  it('pênaltis nunca terminam empatados e são determinísticos', () => {
    for (let i = 0; i < 200; i++) {
      const [h, a] = shootout(Rng.fromSeed(`p${i}`));
      expect(h).not.toBe(a);
    }
    expect(shootout(Rng.fromSeed('x'))).toEqual(shootout(Rng.fromSeed('x')));
  });

  it('primeira fase deixa as folgas de fora e cada clube joga uma vez', () => {
    const c = cup(6, ['c1', 'c2']);
    const fx = drawFirstRound(Rng.fromSeed('s'), c);
    expect(fx).toHaveLength(2);
    const playing = fx.flatMap((f) => [f.homeId, f.awayId]);
    expect(new Set(playing).size).toBe(4);
    expect(playing).not.toContain('c1');
    expect(fx.every((f) => f.date === c.roundDates![0])).toBe(true);
  });

  it('sorteia a fase seguinte só quando a atual acaba, até o campeão', () => {
    const rng = Rng.fromSeed('copa');
    const c = cup(6, ['c1', 'c2']);
    let fixtures = drawFirstRound(rng, c);
    const today = gameDate(2027, 3, 4);
    expect(advanceCup(rng, c, [play(fixtures[0]!, [1, 0]), fixtures[1]!], today)).toEqual([]);
    for (let round = 1; round < c.rounds; round++) {
      fixtures = fixtures.map((f) => (f.score ? f : play(f, [1, 1], [5, 4])));
      const next = advanceCup(rng, c, fixtures, today);
      expect(next.every((f) => f.round === round + 1)).toBe(true);
      expect(next).toHaveLength(teamsInRound(6, round + 1) / 2);
      if (round === 1) expect(next.flatMap((f) => [f.homeId, f.awayId])).toEqual(expect.arrayContaining(['c1', 'c2']));
      fixtures = [...fixtures, ...next];
    }
    expect(cupChampion(c, fixtures)).toBeNull();
    fixtures = fixtures.map((f) => (f.score ? f : play(f, [2, 0])));
    const final = fixtures.find((f) => f.round === c.rounds)!;
    expect(cupChampion(c, fixtures)).toBe(final.homeId);
    expect(advanceCup(rng, c, fixtures, today)).toEqual([]);
  });

  it('uma fase atrasada vai para o dia seguinte', () => {
    const rng = Rng.fromSeed('atraso');
    const c = cup(4);
    const fixtures = drawFirstRound(rng, c).map((f) => play(f, [1, 0]));
    const late = addDays(c.roundDates![1]!, 3);
    expect(advanceCup(rng, c, fixtures, late)[0]?.date).toBe(addDays(late, 1));
  });
});
