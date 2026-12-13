import { describe, expect, it } from 'vitest';
import { Engine, createWorld } from './engine';
import { addDays, gameDate, toIso } from './core/gameDate';
import { loadGameData, type GameData } from './world/data';

const world = () => createWorld({ seed: 'teste', startYear: 2027 });

describe('Engine: tempo e comandos', () => {
  it('carreira nova começa em 2 de janeiro, desempregada, com a Série A montada', () => {
    const w = world();
    expect(w.date).toBe(gameDate(2027, 1, 2));
    expect(w.career.clubId).toBeNull();
    const s = new Engine(w).query('summary');
    expect(s).toMatchObject({ date: w.date, club: null, relations: null, seasonOver: false, pending: {} });
    expect(s.nextMatch?.round).toBe(1);
    expect(Object.keys(w.clubs)).toHaveLength(20);
    expect(w.fixtures).toHaveLength(380);
  });

  it('advanceDays move a data e resume o avanço num evento', () => {
    const engine = new Engine(world());
    const result = engine.execute({ type: 'advanceDays', days: 30 });
    expect(result.ok && result.events[0]).toMatchObject({ type: 'advanced', from: gameDate(2027, 1, 2), to: gameDate(2027, 2, 1) });
    // Sem clube, só chegam mensagens da carreira (propostas de emprego).
    expect(result.ok && result.events.every((e) => e.type === 'advanced' || e.type === 'message' || e.type === 'jobOffered')).toBe(true);
    expect(toIso(engine.date)).toBe('2027-02-01');
    expect(engine.snapshot().career.daysPlayed).toBe(30);
  });

  it('recusa quantidades de dias e datas inválidas sem mudar o estado', () => {
    const engine = new Engine(world());
    for (const days of [0, -1, 1.5, 367]) {
      expect(engine.execute({ type: 'advanceDays', days })).toEqual({ ok: false, error: { code: 'invalidDays' } });
    }
    expect(engine.execute({ type: 'advanceTo', date: engine.date })).toEqual({ ok: false, error: { code: 'invalidDate' } });
    expect(toIso(engine.date)).toBe('2027-01-02');
  });

  it('continue sem clube anda no máximo uma semana', () => {
    const engine = new Engine(world());
    const start = engine.date;
    const result = engine.execute({ type: 'continue' });
    expect(result.ok).toBe(true);
    expect(engine.date - start).toBeGreaterThan(0);
    expect(engine.date - start).toBeLessThanOrEqual(7);
  });

  it('continue com clube para logo depois do jogo do clube', () => {
    const engine = new Engine(world());
    expect(engine.execute({ type: 'takeJob', clubId: 'aurora' })).toMatchObject({ ok: true });
    const next = engine.query('summary').nextMatch!;
    expect([next.home.id, next.away.id]).toContain('aurora');
    // Antes do jogo, o Continuar pode parar em eventos do mercado (propostas, fim da janela).
    let played;
    for (let guard = 0; !played && guard < 30; guard++) {
      const result = engine.execute({ type: 'continue' });
      played = result.ok ? result.events.find((e) => e.type === 'matchPlayed' && e.involvesCareerClub) : undefined;
      if (!played) expect(engine.date).toBeLessThan(next.date);
    }
    expect(played).toBeDefined();
    expect(engine.date).toBe(next.date);
    const match = engine.query('match', { fixtureId: next.fixtureId });
    expect(match?.fixture.score).not.toBeNull();
  });

  it('continue para no último dia da janela, antes do jogo', () => {
    const engine = new Engine(world());
    engine.execute({ type: 'takeJob', clubId: 'aurora' });
    engine.execute({ type: 'advanceTo', date: gameDate(2027, 3, 5) });
    const result = engine.execute({ type: 'continue' });
    expect(result.ok && result.events.some((e) => e.type === 'windowClosing')).toBe(true);
    expect(engine.date).toBe(gameDate(2027, 3, 7));
  });

  it('takeJob só vale para quem está sem clube e para clubes que existem', () => {
    const engine = new Engine(world());
    expect(engine.execute({ type: 'takeJob', clubId: 'nao-existe' })).toEqual({ ok: false, error: { code: 'unknownClub' } });
    engine.execute({ type: 'takeJob', clubId: 'aurora' });
    expect(engine.execute({ type: 'takeJob', clubId: 'estrela' })).toEqual({ ok: false, error: { code: 'alreadyEmployed' } });
    expect(engine.query('summary')).toMatchObject({ club: { id: 'aurora' }, relations: { president: 50 } });
  });

  it('a temporada inteira termina e o continue leva à temporada nova', () => {
    const engine = new Engine(world());
    engine.execute({ type: 'takeJob', clubId: 'cerrado' });
    let guard = 0;
    while (engine.query('summary').nextMatch && guard++ < 300) engine.execute({ type: 'continue' });
    expect(engine.query('summary').seasonOver).toBe(true);
    // Os outros jogos da última rodada ainda podem estar por vir.
    engine.execute({ type: 'advanceDays', days: 20 });
    const table = engine.query('competition', {})!;
    expect(table.standings.every((r) => r.played === 38)).toBe(true);
    expect(table.standings[0]!.zone).toBe('title');
    expect(table.standings.filter((r) => r.zone === 'relegation')).toHaveLength(4);
    const totals = table.standings.reduce((s, r) => s + r.goalsFor - r.goalsAgainst, 0);
    expect(totals).toBe(0);
    // Fora de temporada, o Continuar anda até a virada (ou uma novidade).
    let started = false;
    for (let i = 0; !started && i < 40; i++) {
      const r = engine.execute({ type: 'continue' });
      started = r.ok && r.events.some((e) => e.type === 'seasonStarted');
    }
    expect(started).toBe(true);
    expect(toIso(engine.date)).toBe('2028-01-01');
    const next = engine.query('competition', {})!;
    expect(next.season).toBe(2028);
    expect(next.standings.every((r) => r.played === 0)).toBe(true);
    expect(engine.query('summary').nextMatch).not.toBeNull();
  });

  it('o motor não altera o objeto de mundo recebido', () => {
    const w = world();
    const engine = new Engine(w);
    engine.execute({ type: 'advanceDays', days: 120 });
    expect(w.date).toBe(gameDate(2027, 1, 2));
    expect(w.fixtures.every((f) => f.score === null)).toBe(true);
  });

  it('mesma semente, mesmos comandos, mesmo mundo', () => {
    const a = new Engine(world());
    const b = new Engine(world());
    for (const e of [a, b]) e.execute({ type: 'advanceDays', days: 150 });
    expect(a.snapshot()).toEqual(b.snapshot());
  });

  it('retomar de um snapshot produz o mesmo futuro', () => {
    const a = new Engine(world());
    a.execute({ type: 'advanceDays', days: 110 });
    const b = new Engine(a.snapshot());
    a.execute({ type: 'advanceDays', days: 30 });
    b.execute({ type: 'advanceDays', days: 30 });
    expect(a.snapshot()).toEqual(b.snapshot());
  });
});

describe('Engine: efeitos dos jogos', () => {
  const played = () => {
    const engine = new Engine(world());
    engine.execute({ type: 'advanceTo', date: gameDate(2027, 8, 1) });
    return engine;
  };

  it('jogos dão estatísticas coerentes aos jogadores', () => {
    const w = played().snapshot();
    const reports = Object.values(w.reports);
    const goals = reports.reduce((s, r) => s + r.goals.length, 0);
    const playerGoals = Object.values(w.players).reduce((s, p) => s + p.stats.goals, 0);
    expect(playerGoals).toBe(goals);
    for (const f of w.fixtures.filter((x) => x.score)) {
      const r = w.reports[f.id]!;
      expect(r.goals.filter((g) => g.side === 'home').length).toBe(f.score![0]);
      expect(r.lineups.home.length).toBeGreaterThanOrEqual(11);
      expect(r.lineups.home.length).toBeLessThanOrEqual(16);
    }
  });

  it('suspensos não entram em campo no jogo seguinte do clube', () => {
    const engine = new Engine(world());
    engine.execute({ type: 'advanceTo', date: gameDate(2027, 6, 1) });
    const w = engine.snapshot();
    const suspended = Object.values(w.players).filter((p) => p.suspendedMatches > 0);
    expect(suspended.length).toBeGreaterThan(0);
    engine.execute({ type: 'advanceDays', days: 5 });
    const after = engine.snapshot();
    for (const p of suspended) {
      const f = after.fixtures.find((x) => x.score && x.date > w.date && (x.homeId === p.clubId || x.awayId === p.clubId));
      if (!f) continue;
      const r = after.reports[f.id]!;
      expect([...r.lineups.home, ...r.lineups.away].some((l) => l.playerId === p.id)).toBe(false);
    }
  });

  it('a renda do jogo entra no caixa do mandante', () => {
    // Sem janelas, a IA não compra ninguém e o caixa só muda com a renda.
    const data = loadGameData();
    const closed: GameData = {
      ...data,
      calendars: Object.fromEntries(Object.entries(data.calendars).map(([k, v]) => [k, { ...v, transferWindows: [] }])),
    };
    const engine = new Engine(world(), closed);
    engine.execute({ type: 'advanceTo', date: engine.query('summary').nextMatch!.date });
    const after = engine.snapshot();
    const f = after.fixtures.find((x) => x.score)!;
    const gate = after.reports[f.id]!.gate;
    expect(gate).toBeGreaterThan(0);
    // Toda renda passa pela tesouraria: o livro do mês registra a bilheteria.
    const ledger = after.finance.clubs[f.homeId]!.ledger;
    const booked = ledger.reduce((sum, m) => sum + (m.income['gate'] ?? 0), 0);
    expect(booked).toBe(gate);
  });

  it('lesionados ficam fora até a data de volta', () => {
    const w = played().snapshot();
    const hurt = Object.values(w.players).filter((p) => p.injury);
    for (const p of hurt) expect(p.injury!.until).toBeGreaterThan(w.date);
  });
});

describe('Engine: consultas', () => {
  const engine = new Engine(world());
  engine.execute({ type: 'takeJob', clubId: 'monte-claro' });
  engine.execute({ type: 'advanceTo', date: addDays(gameDate(2027, 5, 1), 0) });

  it('clubOptions traz os 20 clubes, do maior para o menor', () => {
    const options = engine.query('clubOptions', {});
    expect(options).toHaveLength(20);
    expect(options[0]!.reputation).toBeGreaterThanOrEqual(options[19]!.reputation);
    expect(options[0]!.expectation).toBe('title');
    expect(options[19]!.expectation).toBe('survival');
  });

  it('squad devolve o elenco do clube com 26 jogadores', () => {
    const squad = engine.query('squad', {})!;
    expect(squad.club.id).toBe('monte-claro');
    expect(squad.rows).toHaveLength(26);
    expect(squad.rows[0]!.positions[0]).toBe('GK');
  });

  it('player e match devolvem detalhes; ids desconhecidos devolvem null', () => {
    const id = engine.query('squad', {})!.rows[5]!.id;
    expect(engine.query('player', { playerId: id })?.id).toBe(id);
    expect(engine.query('player', { playerId: 'x' })).toBeNull();
    expect(engine.query('match', { fixtureId: 'x' })).toBeNull();
  });

  it('calendar lista só os jogos do clube no intervalo', () => {
    const days = engine.query('calendar', { from: gameDate(2027, 4, 1), to: gameDate(2027, 6, 30) });
    expect(days.length).toBeGreaterThan(5);
    for (const d of days) for (const f of d.fixtures) expect([f.home.id, f.away.id]).toContain('monte-claro');
  });

  it('search encontra clubes e jogadores sem acento', () => {
    expect(engine.query('search', { text: 'aguas' }).some((h) => h.kind === 'club' && h.id === 'aguas-claras')).toBe(true);
    const someone = engine.query('squad', {})!.rows[0]!;
    const lastName = someone.name.split(' ').pop()!;
    expect(engine.query('search', { text: lastName }).some((h) => h.kind === 'player')).toBe(true);
    expect(engine.query('search', { text: 'a' })).toEqual([]);
  });
});
