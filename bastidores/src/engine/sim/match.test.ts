import { describe, expect, it } from 'vitest';
import { Rng } from '../core/rng';
import { gameDate } from '../core/gameDate';
import { createWorld } from '../world/create';
import { loadGameData } from '../world/data';
import { pickLineup, FORMATION_SLOTS, isAvailable } from './lineup';
import { BLOCKS, MAX_SUBS, scoreOf, simulateMatch, type MatchInput } from './match';
import type { WorldState } from '../state/world';

const params = loadGameData().simParams['bra']!;

function inputFor(w: WorldState, homeId: string, awayId: string): MatchInput {
  const team = (id: string) => {
    const club = w.clubs[id]!;
    return { club, coach: w.coaches[club.coachId!]!, squad: Object.values(w.players).filter((p) => p.clubId === id) };
  };
  return { fixtureId: 'f', date: w.date, params, home: team(homeId), away: team(awayId) };
}

/** Uma temporada por semente, sem desgaste acumulado: mede só o modelo de jogo. */
function seasons(seeds: readonly string[]) {
  let n = 0, goals = 0, home = 0, draw = 0, away = 0, reds = 0, shots = 0, ms = 0;
  for (const seed of seeds) {
    const w = createWorld({ seed, startYear: 2027 });
    const rng = Rng.fromSeed(seed);
    for (const f of w.fixtures) {
      const t0 = performance.now();
      const { report } = simulateMatch(inputFor(w, f.homeId, f.awayId), rng);
      ms += performance.now() - t0;
      const [h, a] = scoreOf(report);
      n++;
      goals += h + a;
      if (h > a) home++;
      else if (h === a) draw++;
      else away++;
      reds += report.cards.filter((c) => c.red).length;
      shots += report.stats.shots[0] + report.stats.shots[1];
    }
  }
  return { goals: goals / n, home: home / n, draw: draw / n, away: away / n, reds: reds / n, shots: shots / n, ms: ms / n };
}

describe('simulação de partidas: calibração (GDD 8.1)', () => {
  const stats = seasons(['c1', 'c2', 'c3', 'c4']);

  it('média de gols perto da Série A real (2,2 a 2,7)', () => {
    expect(stats.goals).toBeGreaterThan(2.2);
    expect(stats.goals).toBeLessThan(2.7);
  });

  it('mandante vence mais; empates entre 20% e 32%', () => {
    expect(stats.home).toBeGreaterThan(stats.away + 0.1);
    expect(stats.draw).toBeGreaterThan(0.2);
    expect(stats.draw).toBeLessThan(0.32);
  });

  it('cartões vermelhos e finalizações em faixas realistas', () => {
    expect(stats.reds).toBeGreaterThan(0.1);
    expect(stats.reds).toBeLessThan(0.45);
    expect(stats.shots).toBeGreaterThan(18);
    expect(stats.shots).toBeLessThan(30);
  });

  it('desempenho: menos de 50 ms por partida', () => {
    expect(stats.ms).toBeLessThan(50);
  });
});

describe('simulação de partidas: regras', () => {
  const w = createWorld({ seed: 'regras', startYear: 2027 });
  const clubs = Object.values(w.clubs).sort((a, b) => b.reputation - a.reputation);
  const strong = clubs[0]!.id;
  const weak = clubs[clubs.length - 1]!.id;

  it('o mais forte vence bem mais vezes', () => {
    const rng = Rng.fromSeed('forte');
    let wins = 0, losses = 0;
    for (let i = 0; i < 200; i++) {
      const [h, a] = scoreOf(simulateMatch(inputFor(w, strong, weak), rng).report);
      if (h > a) wins++;
      else if (h < a) losses++;
    }
    expect(wins).toBeGreaterThan(losses * 3);
  });

  it('é determinística para o mesmo estado do gerador', () => {
    const a = simulateMatch(inputFor(w, strong, weak), Rng.fromSeed('x'));
    const b = simulateMatch(inputFor(w, strong, weak), Rng.fromSeed('x'));
    expect(a).toEqual(b);
  });

  it('súmula coerente: 11 titulares, até 5 trocas, minutos e notas válidos', () => {
    const rng = Rng.fromSeed('sumula');
    for (let i = 0; i < 100; i++) {
      const { report } = simulateMatch(inputFor(w, strong, weak), rng);
      for (const side of ['home', 'away'] as const) {
        const subs = report.subs.filter((s) => s.side === side);
        expect(subs.length).toBeLessThanOrEqual(MAX_SUBS);
        expect(report.lineups[side]).toHaveLength(11 + subs.length);
        for (const l of report.lineups[side]) {
          expect(l.minutes).toBeGreaterThan(0);
          expect(l.minutes).toBeLessThanOrEqual(BLOCKS * 5);
          expect(l.rating).toBeGreaterThanOrEqual(30);
          expect(l.rating).toBeLessThanOrEqual(100);
        }
        const onPitch = new Set(report.lineups[side].map((l) => l.playerId));
        for (const g of report.goals.filter((x) => x.side === side)) {
          expect(onPitch.has(g.scorerId)).toBe(true);
          expect(g.assistId).not.toBe(g.scorerId);
        }
      }
      for (const g of report.goals) expect(g.minute).toBeGreaterThanOrEqual(1);
      expect(report.stats.possession[0] + report.stats.possession[1]).toBe(100);
      expect(report.stats.onTarget[0]).toBeLessThanOrEqual(report.stats.shots[0]);
      expect(report.attendance).toBeLessThanOrEqual(w.clubs[strong]!.stadium.capacity);
      expect([...report.lineups.home, ...report.lineups.away].some((l) => l.playerId === report.motmId)).toBe(true);
    }
  });
});

describe('escalação do técnico', () => {
  const w = createWorld({ seed: 'escala', startYear: 2027 });
  const club = Object.values(w.clubs)[0]!;
  const squad = Object.values(w.players).filter((p) => p.clubId === club.id);
  const coach = w.coaches[club.coachId!]!;

  it('11 titulares distintos na formação do técnico, goleiro no gol, banco de 9', () => {
    const l = pickLineup(squad, coach, w.date);
    expect(l.starters.map((s) => s.slot)).toEqual(FORMATION_SLOTS[coach.formation]);
    expect(new Set(l.starters.map((s) => s.playerId)).size).toBe(11);
    expect(w.players[l.starters[0]!.playerId]!.positions[0]).toBe('GK');
    expect(l.bench).toHaveLength(9);
  });

  it('não escala lesionados nem suspensos', () => {
    const [first, second] = squad.filter((p) => p.positions[0] !== 'GK').sort((a, b) => b.ability - a.ability);
    const changed = squad.map((p) =>
      p === first ? { ...p, injury: { kind: 'knee' as const, until: gameDate(2027, 12, 1) } } : p === second ? { ...p, suspendedMatches: 1 } : p,
    );
    expect(isAvailable(changed.find((p) => p.id === first!.id)!, w.date)).toBe(false);
    const l = pickLineup(changed, coach, w.date);
    const ids = [...l.starters.map((s) => s.playerId), ...l.bench];
    expect(ids).not.toContain(first!.id);
    expect(ids).not.toContain(second!.id);
  });

  it('poupa quem está muito cansado se houver opção', () => {
    const best = pickLineup(squad, coach, w.date).starters[5]!.playerId;
    const tired = squad.map((p) => (p.id === best ? { ...p, condition: 40 } : p));
    expect(pickLineup(tired, coach, w.date).starters.map((s) => s.playerId)).not.toContain(best);
  });
});
