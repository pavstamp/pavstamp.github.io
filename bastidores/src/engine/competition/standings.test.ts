import { describe, expect, it } from 'vitest';
import { computeStandings } from './standings';
import type { Competition, Fixture } from '../state/world';
import type { GameDate } from '../core/gameDate';

const comp: Competition = {
  id: 'liga', name: 'Liga', shortName: 'L', nation: 'BRA', type: 'league', tier: 1, season: 2027,
  clubIds: ['a', 'b', 'c', 'd'], points: { win: 3, draw: 1, loss: 0 },
  tiebreakers: ['wins', 'goalDifference', 'goalsFor', 'headToHead'], promotion: 0, relegation: 1, simParamsId: 'bra', rounds: 6,
};
let seq = 0;
const fx = (h: string, a: string, score: [number, number] | null): Fixture => ({
  id: `f${++seq}`, competitionId: 'liga', round: 1, date: seq as GameDate, homeId: h, awayId: a, score,
});

describe('classificação', () => {
  it('soma pontos, gols e forma; ignora jogos não disputados', () => {
    const rows = computeStandings(comp, [fx('a', 'b', [2, 0]), fx('c', 'd', [1, 1]), fx('a', 'c', null)]);
    const a = rows.find((r) => r.clubId === 'a')!;
    expect(a).toMatchObject({ position: 1, played: 1, won: 1, points: 3, goalsFor: 2, goalsAgainst: 0, form: ['W'] });
    expect(rows.find((r) => r.clubId === 'c')).toMatchObject({ drawn: 1, points: 1 });
    expect(rows.at(-1)!.clubId).toBe('b');
  });

  it('desempata por vitórias antes do saldo', () => {
    // a: 1V 0E 1D (3 pts, saldo -3); b: 0V 3E (3 pts, saldo 0)
    const rows = computeStandings(comp, [fx('a', 'c', [1, 0]), fx('a', 'd', [0, 4]), fx('b', 'c', [0, 0]), fx('b', 'd', [1, 1]), fx('b', 'a', [2, 2])]);
    const order = rows.map((r) => r.clubId);
    expect(order.indexOf('a')).toBeLessThan(order.indexOf('b'));
  });

  it('confronto direto decide quando tudo empata', () => {
    const c: Competition = { ...comp, tiebreakers: ['headToHead'] };
    // b vence a no confronto; ambos com 3 pts.
    const rows = computeStandings(c, [fx('b', 'a', [1, 0]), fx('a', 'c', [1, 0])]);
    const order = rows.map((r) => r.clubId);
    expect(order.indexOf('b')).toBeLessThan(order.indexOf('a'));
  });

  it('forma guarda só os últimos 5 resultados', () => {
    const games = Array.from({ length: 7 }, (_, i) => fx('a', 'b', i < 2 ? [0, 1] : [1, 0]));
    const a = computeStandings(comp, games).find((r) => r.clubId === 'a')!;
    expect(a.form).toEqual(['W', 'W', 'W', 'W', 'W']);
  });
});
