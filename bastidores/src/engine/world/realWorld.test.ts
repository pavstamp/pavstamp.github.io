import { describe, expect, it } from 'vitest';
import { gameDate, toYmd } from '../core/gameDate';
import { Rng } from '../core/rng';
import { loadGameData, leagueMembers } from './data';
import { createWorld, derivedFinances, startDateFor } from './create';
import { Engine } from '../engine';
import { openSave } from '../save/migrations';
import { SAVE_FORMAT_ID } from '../save/saveFormat';
import { worldStateSchema } from '../state/world';
import { operationsAnnual, tierScale, tvAnnual } from '../finance/rules';
import { generatePlayer } from '../people/generate';
import { personOrigin } from '../data/names';

const data = loadGameData('real');

describe('dados reais', () => {
  it('carrega 258 clubes em 13 ligas com o número certo de times', () => {
    expect(data.clubs).toHaveLength(258);
    const leagues = data.competitions.filter((c) => c.type === 'league');
    expect(leagues).toHaveLength(13);
    for (const l of leagues) expect(leagueMembers(data.clubs, l)).toHaveLength(l.teams);
    // Ligas primeiro (as copas dependem delas).
    expect(data.competitions.findIndex((c) => c.type === 'cup')).toBe(leagues.length);
  });

  it('cada país tem uma copa com os clubes das suas ligas', () => {
    const cups = data.competitions.filter((c) => c.type === 'cup');
    expect(cups.map((c) => c.nation).sort()).toEqual(['BRA', 'ESP', 'FRA', 'GER', 'ENG', 'ITA'].sort());
    for (const cup of cups) {
      expect(cup.entrants?.length).toBeGreaterThan(0);
      expect(cup.prizeByRoundCents?.length).toBeGreaterThan(0);
    }
  });

  it('finanças derivadas crescem com a reputação e respeitam o piso', () => {
    const low = derivedFinances({ reputation: 20, nation: 'ENG', model: 'saf' });
    const high = derivedFinances({ reputation: 90, nation: 'ENG', model: 'saf' });
    expect(high.balanceCents).toBeGreaterThan(low.balanceCents);
    expect(low.transferBudgetCents).toBe(80_000_000);
    expect(derivedFinances({ reputation: 50, nation: 'BRA', model: 'association' }).debtCents).toBeGreaterThan(derivedFinances({ reputation: 50, nation: 'BRA', model: 'saf' }).debtCents);
  });

  it('a escala por divisão reduz TV e operação', () => {
    const rules = data.financeRules['BRA']!;
    expect(tierScale(rules, 1)).toBe(1);
    expect(tierScale(rules, 9)).toBe(rules.tierScale.at(-1));
    expect(tvAnnual(rules, 1, 20, 2)).toBeLessThan(tvAnnual(rules, 1, 20, 1));
    expect(operationsAnnual(rules, 30000, 50, 3)).toBeLessThan(operationsAnnual(rules, 30000, 50, 1));
  });
});

describe('mundo real', () => {
  const bra = createWorld({ seed: 'real', startYear: 2027, dataset: 'real', region: 'bra' }, data);
  const eur = createWorld({ seed: 'real', startYear: 2027, dataset: 'real', region: 'eur' }, data);

  it('a região define a data de início e a temporada de cada competição', () => {
    expect(bra.date).toBe(startDateFor('bra', 2027));
    expect(eur.date).toBe(gameDate(2027, 7, 1));
    expect(bra.competitions['bra-serie-a']).toMatchObject({ season: 2027 });
    expect(bra.competitions['eng-premier']).toMatchObject({ season: 2027, crossesYear: true });
    // Começando em julho, o Brasileirão de 2027 já começou: a próxima é a de 2028.
    expect(eur.competitions['bra-serie-a']).toMatchObject({ season: 2028 });
    expect(eur.competitions['eng-premier']).toMatchObject({ season: 2027 });
  });

  it('passa no esquema do save', () => {
    expect(worldStateSchema.safeParse(JSON.parse(JSON.stringify(bra))).success).toBe(true);
  });

  it('nenhum clube joga duas vezes no mesmo dia nem em dias seguidos por causa da copa', () => {
    const days = new Map<string, number[]>();
    for (const f of bra.fixtures) {
      for (const id of [f.homeId, f.awayId]) days.set(id, [...(days.get(id) ?? []), f.date]);
    }
    for (const [, list] of days) expect(new Set(list).size).toBe(list.length);
    const cupDates = Object.values(bra.competitions).flatMap((c) => (c.type === 'cup' ? (c.roundDates ?? []).map((d) => [c, d] as const) : []));
    for (const [c, d] of cupDates) {
      const clash = bra.fixtures.some((f) => f.competitionId !== c.id && Math.abs(f.date - d) <= 1 && c.clubIds.includes(f.homeId));
      expect(clash).toBe(false);
    }
  });

  it('elencos têm nomes e contratos do país da liga', () => {
    const arsenal = Object.values(bra.players).filter((p) => p.clubId === 'arsenal');
    expect(arsenal.length).toBeGreaterThan(15);
    expect(arsenal.filter((p) => p.nationality === 'ENG').length).toBeGreaterThan(arsenal.length / 4);
    // Contratos europeus acabam em 30 de junho.
    for (const p of arsenal) expect(toYmd(p.contract!.endDate)).toMatchObject({ month: 6, day: 30 });
  });

  it('o caminho brasileiro da geração não mudou', () => {
    const a = Rng.fromSeed('o');
    const b = Rng.fromSeed('o');
    expect(personOrigin(a, 'BRA', 0.8)).toEqual(personOrigin(b, undefined, 0.8));
    const ctx = (rng: Rng) => ({ rng, today: gameDate(2027, 1, 2), clubId: 'x', clubReputation: 50, nextId: () => 'p1' });
    expect(generatePlayer({ ...ctx(Rng.fromSeed('g')), nation: 'BRA' }, 'ST')).toEqual(generatePlayer(ctx(Rng.fromSeed('g')), 'ST'));
  });

  it('consultas: lista de competições, liga padrão pela região e vista da copa', () => {
    const e = new Engine(eur, data);
    const list = e.query('competitions');
    expect(list.length).toBe(data.competitions.length);
    expect(e.query('competition')?.id).toBe('eng-premier');
    expect(new Engine(createWorld({ seed: 'q', startYear: 2027, dataset: 'real' }, data), data).query('competition')?.id).toBe('bra-serie-a');
    const fa = e.query('competition', { competitionId: 'eng-fa-cup' })!;
    expect(fa.type).toBe('cup');
    expect(fa.cupRounds.length).toBe(fa.rounds);
    expect(fa.cupRounds[0]?.fixtures.length).toBeGreaterThan(0);
    expect(fa.champion).toBeNull();
  });

  it('com clube, relatórios só ficam guardados nas competições do clube', () => {
    const e = new Engine(createWorld({ seed: 'rel', startYear: 2027, dataset: 'real' }, data), data);
    expect(e.execute({ type: 'takeJob', clubId: 'flamengo' })).toMatchObject({ ok: true });
    e.execute({ type: 'advanceDays', days: 120 });
    const w = e.snapshot();
    const reported = Object.keys(w.reports).map((id) => w.fixtures.find((f) => f.id === id)!.competitionId);
    expect(reported.length).toBeGreaterThan(0);
    for (const c of new Set(reported)) expect(w.competitions[c]!.clubIds).toContain('flamengo');
    expect(w.fixtures.some((f) => f.score && f.competitionId === 'eng-premier')).toBe(false);
  }, 30_000);
});

describe('migração v5 → v6', () => {
  it('saves antigos viram mundo fictício com carreira no Brasil', () => {
    const w = createWorld({ seed: 'v5', startYear: 2027 }) as unknown as Record<string, unknown>;
    delete w['dataset'];
    delete w['region'];
    const result = openSave({ format: SAVE_FORMAT_ID, formatVersion: 5, world: w });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.migratedFrom).toBe(5);
    expect(result.envelope.world).toMatchObject({ dataset: 'fictional', region: 'bra' });
  });
});
