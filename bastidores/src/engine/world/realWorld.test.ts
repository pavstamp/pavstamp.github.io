import { describe, expect, it } from 'vitest';
import { gameDate, toYmd } from '../core/gameDate';
import { Rng } from '../core/rng';
import { loadGameData, leagueMembers, validateSquads } from './data';
import { createWorld, derivedFinances, startDateFor } from './create';
import { Engine } from '../engine';
import { openSave } from '../save/migrations';
import { SAVE_FORMAT_ID } from '../save/saveFormat';
import { worldStateSchema } from '../state/world';
import { operationsAnnual, tierScale, tvAnnual } from '../finance/rules';
import { generatePlayer, shiftYears } from '../people/generate';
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

describe('elencos reais', () => {
  const bra = createWorld({ seed: 'elenco', startYear: 2027, dataset: 'real', region: 'bra' }, data);
  const eur = createWorld({ seed: 'elenco', startYear: 2027, dataset: 'real', region: 'eur' }, data);
  const squad = (w: typeof bra, club: string) => Object.values(w.players).filter((p) => p.clubId === club);

  it('os arquivos cobrem os 258 clubes com jogadores únicos', () => {
    expect(Object.keys(data.squads)).toHaveLength(258);
    expect(data.squadYear).toBe(2025);
    const all = Object.values(data.squads).flat();
    expect(all.length).toBeGreaterThan(6000);
    expect(new Set(all.map((p) => p.id)).size).toBe(all.length);
  });

  it('o jogador real chega com nome, posição e datas levadas ao ano de início', () => {
    const saka = squad(eur, 'arsenal').find((p) => p.lastName === 'Saka')!;
    expect(saka).toMatchObject({ id: 'tm433177', firstName: 'Bukayo', nationality: 'ENG', foot: 'left' });
    expect(saka.positions[0]).toBe('RW');
    // Nascido em 05/09/2001 e com contrato até 30/06/2027 na coleta (2025): dois anos depois.
    expect(toYmd(saka.birthDate)).toEqual({ year: 2003, month: 9, day: 5 });
    expect(toYmd(saka.contract!.endDate)).toEqual({ year: 2029, month: 6, day: 30 });
    expect(Math.abs(saka.ability - 181)).toBeLessThanOrEqual(6);
    const pedri = squad(eur, 'barcelona').find((p) => p.knownAs === 'Pedri')!;
    expect(pedri.potential).toBeGreaterThan(pedri.ability);
  });

  it('empréstimo entre clubes do jogo vira empréstimo, com volta marcada', () => {
    const fuchs = bra.players['tm563692']!;
    expect(fuchs.clubId).toBe('palmeiras');
    expect(fuchs.loan).toMatchObject({ parentClubId: 'atletico-mg', wageSharePct: 100 });
    expect(toYmd(fuchs.loan!.until)).toMatchObject({ year: 2027, month: 12, day: 31 });
  });

  it('elencos curtos são completados e todo time tem goleiros', () => {
    for (const club of Object.keys(bra.clubs)) {
      const s = squad(bra, club);
      expect(s.length, club).toBeGreaterThanOrEqual(22);
      expect(s.filter((p) => p.positions[0] === 'GK').length, club).toBeGreaterThanOrEqual(3);
    }
    // O Maranhão tem só três jogadores na base de dados.
    expect(squad(bra, 'maranhao').filter((p) => p.id.startsWith('tm'))).toHaveLength(3);
  });

  it('a folha fica na escala do elenco que o gerador faria', () => {
    const generated = createWorld({ seed: 'elenco', startYear: 2027, dataset: 'real', region: 'eur' }, { ...data, squads: {} });
    const bill = (w: typeof bra, club: string) => squad(w, club).reduce((s, p) => s + (p.contract?.wageWeekly ?? 0), 0);
    // Cada clube varia com o sorteio do elenco de referência; somados, batem.
    const ratios = Object.keys(eur.clubs).map((club) => bill(eur, club) / bill(generated, club));
    const total = Object.keys(eur.clubs).reduce((s, c) => s + bill(eur, c), 0) / Object.keys(eur.clubs).reduce((s, c) => s + bill(generated, c), 0);
    expect(total).toBeGreaterThan(0.9);
    expect(total).toBeLessThan(1.1);
    expect(Math.min(...ratios)).toBeGreaterThan(0.4);
    expect(Math.max(...ratios)).toBeLessThan(2.5);
    // Dentro do elenco, o melhor ganha mais que o pior.
    const ars = squad(eur, 'arsenal').sort((a, b) => b.ability - a.ability);
    expect(ars[0]!.contract!.wageWeekly).toBeGreaterThan(ars.at(-1)!.contract!.wageWeekly);
  });

  it('referências quebradas nos elencos são recusadas', () => {
    const p = data.squads['flamengo']![0]!;
    expect(() => validateSquads({ inexistente: [p] }, data.clubs)).toThrow(/clube desconhecido/);
    expect(() => validateSquads({ flamengo: [p, p] }, data.clubs)).toThrow(/duplicado/);
    expect(() => validateSquads({ flamengo: [{ ...p, loan: { from: 'x', until: '2026-01-01' } }] }, data.clubs)).toThrow(/empréstimo/);
  });

  it('datas de 29/02 caem em 28/02 em ano não bissexto', () => {
    expect(toYmd(shiftYears('2004-02-29', 1))).toEqual({ year: 2005, month: 2, day: 28 });
    expect(toYmd(shiftYears('2004-02-29', 4))).toEqual({ year: 2008, month: 2, day: 29 });
  });
});
