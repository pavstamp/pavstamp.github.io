import { describe, expect, it } from 'vitest';
import { clubFileSchema, parseDataFile } from '../data/schemas';
import { validateReferences, loadGameData } from './data';
import { createWorld } from './create';
import { worldStateSchema } from '../state/world';
import { ageOn } from '../people/ability';
import { weekday } from '../core/gameDate';

describe('dados do jogo', () => {
  it('todos os arquivos de dados passam nos esquemas e nas referências', () => {
    const data = loadGameData();
    expect(data.clubs).toHaveLength(20);
    expect(data.competitions[0]?.teams).toBe(20);
  });

  it('erros de arquivo dizem o campo e o motivo', () => {
    expect(() => parseDataFile(clubFileSchema, { id: 'X Y' }, 'clube.json')).toThrow(/clube\.json inválido:\n {2}id: id em minúsculas/);
  });

  it('referências quebradas são recusadas', () => {
    const data = loadGameData();
    const broken = data.clubs.map((c, i) => (i === 0 ? { ...c, rivals: ['inexistente'] } : c));
    expect(() => validateReferences(broken, data.competitions, data.nations)).toThrow(/rival desconhecido/);
    const dup = [...data.clubs, data.clubs[0]!];
    expect(() => validateReferences(dup, data.competitions, data.nations)).toThrow(/duplicado/);
  });
});

describe('criação do mundo', () => {
  const w = createWorld({ seed: 'mundo', startYear: 2027 });

  it('é determinística pela semente', () => {
    expect(createWorld({ seed: 'mundo', startYear: 2027 })).toEqual(w);
    expect(createWorld({ seed: 'outro', startYear: 2027 })).not.toEqual(w);
  });

  it('passa no esquema do save', () => {
    expect(worldStateSchema.safeParse(JSON.parse(JSON.stringify(w))).success).toBe(true);
  });

  it('cada clube tem 26 jogadores, técnico e ao menos 2 goleiros', () => {
    for (const club of Object.values(w.clubs)) {
      const squad = Object.values(w.players).filter((p) => p.clubId === club.id);
      expect(squad).toHaveLength(26);
      expect(squad.filter((p) => p.positions[0] === 'GK').length).toBeGreaterThanOrEqual(2);
      expect(club.coachId && w.coaches[club.coachId]?.clubId).toBe(club.id);
    }
  });

  it('jogadores têm idade, contrato e valores plausíveis', () => {
    for (const p of Object.values(w.players).filter((x) => x.clubId)) {
      const age = ageOn(p.birthDate, w.date);
      expect(age).toBeGreaterThanOrEqual(16);
      expect(age).toBeLessThanOrEqual(36);
      expect(p.potential).toBeGreaterThanOrEqual(p.ability);
      expect(p.contract!.endDate).toBeGreaterThan(w.date);
      expect(p.contract!.wageWeekly).toBeGreaterThan(0);
      expect(Number.isInteger(p.value)).toBe(true);
    }
  });

  it('há jogadores livres, sem contrato, e o teto salarial cobre a folha inicial', () => {
    const free = Object.values(w.players).filter((p) => !p.clubId);
    expect(free).toHaveLength(60);
    for (const p of free) expect(p.contract).toBeNull();
    for (const c of Object.values(w.clubs)) {
      const bill = Object.values(w.players).filter((p) => p.clubId === c.id).reduce((s, p) => s + (p.contract?.wageWeekly ?? 0), 0);
      expect(c.finances.wageBudgetWeekly).toBeGreaterThanOrEqual(bill);
    }
    expect(w.market.negotiations).toEqual([]);
  });

  it('clubes maiores têm elencos melhores, em média', () => {
    const level = (id: string) => {
      const top = Object.values(w.players).filter((p) => p.clubId === id).map((p) => p.ability).sort((a, b) => b - a).slice(0, 11);
      return top.reduce((s, a) => s + a, 0) / 11;
    };
    const clubs = Object.values(w.clubs).sort((a, b) => b.reputation - a.reputation);
    const top5 = clubs.slice(0, 5).reduce((s, c) => s + level(c.id), 0) / 5;
    const bottom5 = clubs.slice(-5).reduce((s, c) => s + level(c.id), 0) / 5;
    expect(top5 - bottom5).toBeGreaterThan(15);
  });

  it('a tabela tem 38 rodadas; cada clube joga 19 em casa e 19 fora, nunca dois jogos no mesmo dia', () => {
    expect(w.fixtures).toHaveLength(380);
    for (const id of Object.keys(w.clubs)) {
      const games = w.fixtures.filter((f) => f.homeId === id || f.awayId === id);
      expect(games).toHaveLength(38);
      expect(games.filter((f) => f.homeId === id)).toHaveLength(19);
      expect(new Set(games.map((f) => f.date)).size).toBe(38);
    }
    for (const f of w.fixtures) expect([0, 3, 6]).toContain(weekday(f.date));
  });
});
