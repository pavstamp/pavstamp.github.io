import { describe, expect, it } from 'vitest';
import { gameDate } from '../core/gameDate';
import { cents } from '../core/money';
import { Engine, createWorld } from '../engine';
import { ageOn } from '../people/ability';
import type { WorldState } from '../state/world';
import { AI_SQUAD_TARGET, applyMovements, reputationAfter, retirementChance, seasonBudget } from './rollover';

describe('regras da virada', () => {
  it('sobem e descem tantos quanto o menor entre rebaixamento e acesso; a última divisão não cai', () => {
    const a = { id: 'a', tier: 1, promotion: 0, relegation: 3, order: ['a1', 'a2', 'a3', 'a4', 'a5'] };
    const b = { id: 'b', tier: 2, promotion: 2, relegation: 4, order: ['b1', 'b2', 'b3', 'b4', 'b5'] };
    const { members, moved } = applyMovements([b, a]);
    expect(members.get('a')).toEqual(['a1', 'a2', 'a3', 'b1', 'b2']);
    expect(members.get('b')).toEqual(['a4', 'a5', 'b3', 'b4', 'b5']);
    expect(moved.get('a5')).toBe('relegated');
    expect(moved.get('b2')).toBe('promoted');
    expect(moved.has('b5')).toBe(false);
  });

  it('reputação: surpresa, acesso, queda e título', () => {
    expect(reputationAfter(60, 1, 10, 20, null)).toBeGreaterThan(60);
    expect(reputationAfter(60, 20, 10, 20, 'relegated')).toBeLessThan(57);
    expect(reputationAfter(50, 1, 1, 20, 'promoted')).toBe(54);
    expect(reputationAfter(1, 20, 1, 20, 'relegated')).toBe(1);
  });

  it('aposentadoria só a partir dos 33, mais provável com a idade, menos para craques', () => {
    expect(retirementChance(32, 100)).toBe(0);
    expect(retirementChance(36, 100)).toBeGreaterThan(retirementChance(34, 100));
    expect(retirementChance(36, 160)).toBeLessThan(retirementChance(36, 100));
  });

  it('verba nova: base mais 15% do caixa positivo, arredondada a €100 mil', () => {
    expect(seasonBudget(1_000_000_000, cents(-5_000_000_000))).toBe(1_000_000_000);
    expect(seasonBudget(1_000_000_000, cents(2_000_000_000))).toBe(1_300_000_000);
  });
});

/** Mundo real com o Brasil inteiro decidido: o mandante de maior reputação vence. */
function braSeasonDone(): Engine {
  const engine = new Engine(createWorld({ seed: 'virada', startYear: 2027, dataset: 'real', region: 'bra' }));
  const r = engine.execute({ type: 'takeJob', clubId: 'flamengo' });
  if (!r.ok) throw new Error(r.error.code);
  const w = engine.snapshot();
  const bra = new Set(Object.values(w.competitions).filter((c) => c.nation === 'BRA' && c.type === 'league').map((c) => c.id));
  for (const f of w.fixtures) {
    if (!bra.has(f.competitionId) || f.score) continue;
    const home = w.clubs[f.homeId]!.reputation;
    const away = w.clubs[f.awayId]!.reputation;
    f.score = home >= away ? [2, 0] : [0, 1];
  }
  // A IA renova contratos três semanas antes do fim; pulando o ano, renovamos aqui.
  for (const p of Object.values(w.players)) if (p.contract && p.contract.endDate <= gameDate(2027, 12, 31)) p.contract.endDate = gameDate(2028, 12, 31);
  w.date = gameDate(2027, 12, 31);
  return new Engine(w);
}

describe('virada de temporada no mundo real', () => {
  it('Brasil vira em 1º de janeiro: acesso, rebaixamento, tabelas, copa, elencos e orçamento', () => {
    const engine = braSeasonDone();
    const before = engine.snapshot();
    const serieA = before.competitions['bra-serie-a']!;
    const serieB = before.competitions['bra-serie-b']!;
    const r = engine.execute({ type: 'advanceDays', days: 1 });
    expect(r.ok && r.events.some((e) => e.type === 'seasonStarted' && e.nation === 'BRA' && e.season === 2028)).toBe(true);
    const w: WorldState = engine.snapshot();

    // Histórico com a classificação final.
    const rec = w.history.seasons.find((s) => s.nation === 'BRA' && s.season === 2027)!;
    expect(rec.leagues.map((l) => l.competitionId)).toEqual(['bra-serie-a', 'bra-serie-b', 'bra-serie-c']);
    const finalA = rec.leagues[0]!.order;
    const finalB = rec.leagues[1]!.order;

    // Quatro descem, quatro sobem.
    const a = w.competitions['bra-serie-a']!;
    expect(a.season).toBe(2028);
    expect(a.clubIds).toHaveLength(20);
    for (const id of finalA.slice(-4)) expect(w.competitions['bra-serie-b']!.clubIds).toContain(id);
    for (const id of finalB.slice(0, 4)) expect(a.clubIds).toContain(id);
    // Ninguém some: as três divisões têm os mesmos 60 clubes.
    const all = (ws: WorldState) => new Set(['bra-serie-a', 'bra-serie-b', 'bra-serie-c'].flatMap((id) => ws.competitions[id]!.clubIds));
    expect(all(w)).toEqual(all(before));
    expect(serieA.clubIds.filter((id) => a.clubIds.includes(id))).toHaveLength(16);
    expect(serieB.season).toBe(2027);

    // Tabelas novas, sem jogos da temporada passada.
    const braFixtures = w.fixtures.filter((f) => f.competitionId.startsWith('bra-'));
    expect(braFixtures.every((f) => f.score === null && f.id.includes('2028'))).toBe(true);
    expect(braFixtures.filter((f) => f.competitionId === 'bra-serie-a')).toHaveLength(380);
    expect(w.competitions['bra-copa']!.season).toBe(2028);
    expect(braFixtures.some((f) => f.competitionId === 'bra-copa')).toBe(true);
    // A Europa segue na temporada dela.
    expect(w.competitions['eng-premier']!.season).toBe(2027);
    expect(w.season).toBe(2028);

    // Números zerados, veteranos aposentados, IA com elenco completo.
    const bra = new Set(Object.values(w.clubs).filter((c) => c.nation === 'BRA').map((c) => c.id));
    const players = Object.values(w.players).filter((p) => p.clubId && bra.has(p.clubId));
    expect(players.every((p) => p.stats.apps === 0)).toBe(true);
    expect(w.history.retired).toBeGreaterThan(0);
    expect(Object.values(w.players).some((p) => p.retired && ageOn(p.birthDate, w.date) >= 33)).toBe(true);
    for (const id of bra) {
      if (id === 'flamengo') continue;
      expect(players.filter((p) => p.clubId === id).length).toBeGreaterThanOrEqual(AI_SQUAD_TARGET);
    }
    // Aposentado não aparece no mercado.
    const retired = Object.values(w.players).find((p) => p.retired)!;
    expect(engine.query('search', { text: retired.lastName }).some((h) => h.id === retired.id)).toBe(false);

    // Carreira: temporada no currículo, mensagem da diretoria, meta nova.
    const stint = w.career.profile.history.at(-1)!;
    expect(stint.seasons).toHaveLength(1);
    expect(stint.seasons[0]).toMatchObject({ season: 2027, competitionId: 'bra-serie-a', position: finalA.indexOf('flamengo') + 1 });
    expect(w.people.messages.some((m) => m.key.startsWith('newSeason.'))).toBe(true);
    expect(w.career.goal).not.toBeNull();
    expect(engine.query('summary').nextMatch).not.toBeNull();
  }, 60_000);
});
