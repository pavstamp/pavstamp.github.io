import { describe, expect, it } from 'vitest';
import { doubleRoundRobin, singleRoundRobin } from './roundRobin';
import { firstSaturdayOnOrAfter, matchDate, roundSlots } from './seasonCalendar';
import { gameDate, toIso, weekday } from '../core/gameDate';

const teams = Array.from({ length: 20 }, (_, i) => `t${i}`);

describe('turno e returno', () => {
  it('cada time joga uma vez por rodada e enfrenta todos uma vez por turno', () => {
    const rounds = singleRoundRobin(teams);
    expect(rounds).toHaveLength(19);
    for (const round of rounds) {
      const seen = round.flat();
      expect(new Set(seen).size).toBe(20);
    }
    const pairs = new Set(rounds.flat().map(([h, a]) => [h, a].sort().join('-')));
    expect(pairs.size).toBe(190);
  });

  it('o returno inverte o mando e ninguém joga 3 vezes seguidas no mesmo mando', () => {
    const rounds = doubleRoundRobin(teams);
    expect(rounds).toHaveLength(38);
    for (let r = 0; r < 19; r++) {
      rounds[r]!.forEach(([h, a], i) => expect(rounds[r + 19]![i]).toEqual([a, h]));
    }
    for (const t of teams) {
      const homes = rounds.map((round) => round.some(([h]) => h === t));
      for (let i = 2; i < homes.length; i++) {
        expect(homes[i] === homes[i - 1] && homes[i] === homes[i - 2]).toBe(false);
      }
    }
  });

  it('recusa número ímpar ou insuficiente de times', () => {
    expect(() => singleRoundRobin(['a'])).toThrow();
    expect(() => singleRoundRobin(['a', 'b', 'c'])).toThrow();
  });
});

describe('calendário da temporada', () => {
  const template = { id: 'x', firstRoundOnOrAfter: '04-10', midweekRoundWeeks: [1, 3], breakWeeks: [2], transferWindows: [], roundWeeks: [] };

  it('primeiro sábado a partir de uma data', () => {
    expect(toIso(firstSaturdayOnOrAfter(gameDate(2027, 4, 10)))).toBe('2027-04-10');
    expect(toIso(firstSaturdayOnOrAfter(gameDate(2027, 4, 11)))).toBe('2027-04-17');
  });

  it('distribui rodadas em fins de semana e quartas, pulando pausas', () => {
    const slots = roundSlots(template, 2027, 6);
    expect(slots.map((s) => `${s.kind}:${toIso(s.date)}`)).toEqual([
      'weekend:2027-04-10',
      'weekend:2027-04-17',
      'midweek:2027-04-21',
      'weekend:2027-05-01',
      'midweek:2027-05-05',
      'weekend:2027-05-08',
    ]);
  });

  it('jogos de fim de semana dividem sábado e domingo', () => {
    const [slot] = roundSlots(template, 2027, 1);
    expect(weekday(matchDate(slot!, 0))).toBe(6);
    expect(weekday(matchDate(slot!, 1))).toBe(0);
  });
});
