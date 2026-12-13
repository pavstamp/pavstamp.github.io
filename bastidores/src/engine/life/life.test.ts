import { describe, expect, it } from 'vitest';
import { addDays, gameDate } from '../core/gameDate';
import { cents } from '../core/money';
import { Rng } from '../core/rng';
import { Engine, createWorld } from '../engine';
import type { CommandResult } from '../commands/types';
import { generateAttributes } from '../people/generate';
import { computeAbility } from '../people/ability';
import { openSave } from '../save/migrations';
import { SAVE_FORMAT_ID } from '../save/saveFormat';
import { FACILITY_KINDS, FAN_GROUPS, type Player, type WorldState } from '../state/world';
import { developWeek } from './development';
import { costScale, developmentFactor, injuryFactor, quoteWork } from './facilities';
import { approvalChance, needsApproval, oppositionChance, protestChance } from './politics';
import { leakChance } from './press';
import { PRO_AGE } from './academy';

const SAF = 'riacho-grande';
const ASSOCIATION = 'monte-claro';

function world(seed = 'clube-vivo'): WorldState {
  return createWorld({ seed, startYear: 2027 });
}

function ok(result: CommandResult): CommandResult & { ok: true } {
  if (!result.ok) throw new Error(`comando falhou: ${result.error.code}`);
  return result;
}

function code(result: CommandResult): string | null {
  return result.ok ? null : result.error.code;
}

function hired(clubId = SAF, w: WorldState = world()): Engine {
  const engine = new Engine(w);
  ok(engine.execute({ type: 'takeJob', clubId }));
  return engine;
}

/** Reabre o motor com o estado mexido (o motor trabalha numa cópia). */
function edit(engine: Engine, change: (w: WorldState) => void): Engine {
  const w = engine.snapshot();
  change(w);
  return new Engine(w);
}

function testPlayer(rng: Rng, age: number, ability: number, potential: number): Player {
  const attributes = generateAttributes(rng, 'CM', ability / 10);
  const p = {
    id: 'x',
    positions: ['CM'],
    attributes,
    potential,
    personality: { professionalism: 12, ambition: 10, loyalty: 10, temperament: 10 },
  } as unknown as Player;
  p.ability = computeAbility(p);
  p.potential = Math.max(potential, p.ability);
  void age;
  return p;
}

describe('estrutura', () => {
  it('todo clube tem cinco estruturas de 1 a 5; clubes maiores têm estrutura melhor', () => {
    const w = world();
    const avg = (id: string) => FACILITY_KINDS.reduce((s, k) => s + (w.life.facilities[id]?.[k] ?? 0), 0) / FACILITY_KINDS.length;
    for (const club of Object.values(w.clubs)) {
      const f = w.life.facilities[club.id];
      expect(f).toBeDefined();
      for (const k of FACILITY_KINDS) expect(f?.[k]).toBeGreaterThanOrEqual(1);
      for (const k of FACILITY_KINDS) expect(f?.[k]).toBeLessThanOrEqual(5);
    }
    const clubs = Object.values(w.clubs).sort((a, b) => b.reputation - a.reputation);
    const top = clubs.slice(0, 5).reduce((s, c) => s + avg(c.id), 0) / 5;
    const bottom = clubs.slice(-5).reduce((s, c) => s + avg(c.id), 0) / 5;
    expect(top).toBeGreaterThan(bottom);
  });

  it('níveis mudam evolução e lesões; obras custam o quadrado do nível', () => {
    const f1 = { training: 1, medical: 1, youth: 1, analysis: 1, stadium: 1 };
    const f5 = { training: 5, medical: 5, youth: 5, analysis: 5, stadium: 5 };
    expect(developmentFactor(f5)).toBeGreaterThan(developmentFactor(f1));
    expect(injuryFactor(f5)).toBeLessThan(injuryFactor(f1));
    const club = world().clubs[SAF]!;
    const low = quoteWork(club, { ...f1, training: 1 }, 'training');
    const high = quoteWork(club, { ...f1, training: 3 }, 'training');
    expect(low && high && high.totalCost / low.totalCost).toBeCloseTo(16 / 4, 1);
    expect(quoteWork(club, f5, 'training')).toBeNull();
    expect(quoteWork(club, f5, 'expansion')?.seats).toBeGreaterThan(0);
    expect(costScale(90)).toBeGreaterThan(costScale(30));
  });

  it('obra: parcela todo dia 1, termina no prazo e sobe o nível', () => {
    let engine = hired();
    engine = edit(engine, (w) => {
      w.life.facilities[SAF]!.analysis = 2;
      w.clubs[SAF]!.finances.balance = cents(50_000_000_000);
    });
    const view = engine.query('facilities');
    const quote = view?.rows.find((r) => r.kind === 'analysis')?.quote;
    expect(quote?.toLevel).toBe(3);
    expect(quote?.needsApproval).toBe(false);
    const before = engine.snapshot().finance.clubs[SAF]!.ledger.reduce((s, m) => s + (m.expense['works'] ?? 0), 0);
    ok(engine.execute({ type: 'startWork', kind: 'analysis' }));
    expect(code(engine.execute({ type: 'startWork', kind: 'analysis' }))).toBe('workInProgress');
    engine.execute({ type: 'advanceDays', days: 40 });
    const w1 = engine.snapshot();
    expect(w1.life.works).toHaveLength(1);
    expect(w1.life.works[0]!.paidMonths).toBeGreaterThanOrEqual(1);
    for (let i = 0; i < 3; i++) engine.execute({ type: 'advanceDays', days: 60 });
    const w2 = engine.snapshot();
    expect(w2.life.works).toHaveLength(0);
    expect(w2.life.facilities[SAF]!.analysis).toBe(3);
    const paid = w2.finance.clubs[SAF]!.ledger.reduce((s, m) => s + (m.expense['works'] ?? 0), 0) - before;
    expect(paid).toBe(quote?.totalCost);
    expect(w2.people.messages.some((m) => m.key === 'workDone')).toBe(true);
  });

  it('no máximo duas obras ao mesmo tempo; nível 5 não tem obra', () => {
    let engine = hired();
    engine = edit(engine, (w) => {
      Object.assign(w.life.facilities[SAF]!, { training: 1, medical: 1, youth: 1, analysis: 5 });
      w.clubs[SAF]!.finances.balance = cents(50_000_000_000);
    });
    ok(engine.execute({ type: 'startWork', kind: 'training' }));
    ok(engine.execute({ type: 'startWork', kind: 'medical' }));
    expect(code(engine.execute({ type: 'startWork', kind: 'youth' }))).toBe('maxWorks');
    expect(code(engine.execute({ type: 'startWork', kind: 'analysis' }))).toBe('maxLevel');
  });
});

describe('evolução dos jogadores', () => {
  it('jovem com margem cresce sem passar do potencial; veterano cai', () => {
    const rng = new Rng([1, 2, 3, 4]);
    const young = testPlayer(rng, 18, 90, 150);
    const start = young.ability;
    for (let w = 0; w < 104; w++) developWeek(rng, young, { age: 18, training: 1.15, youthFocus: 14, playtime: 0.8 });
    expect(young.ability).toBeGreaterThan(start + 8);
    expect(young.ability).toBeLessThanOrEqual(young.potential);

    const old = testPlayer(rng, 34, 140, 140);
    const oldStart = old.ability;
    for (let w = 0; w < 52; w++) developWeek(rng, old, { age: 34, training: 1, youthFocus: 10, playtime: 1 });
    expect(old.ability).toBeLessThan(oldStart);
    expect(old.potential).toBeGreaterThanOrEqual(old.ability);
  });

  it('CT melhor e mais minutos fazem crescer mais', () => {
    const grow = (training: number, playtime: number) => {
      const rng = new Rng([9, 8, 7, 6]);
      let total = 0;
      for (let i = 0; i < 60; i++) {
        const p = testPlayer(rng, 19, 80, 150);
        const s = p.ability;
        for (let w = 0; w < 52; w++) developWeek(rng, p, { age: 19, training, youthFocus: 10, playtime });
        total += p.ability - s;
      }
      return total;
    };
    expect(grow(1.3, 1)).toBeGreaterThan(grow(0.7, 0));
  });

  it('o mundo evolui toda segunda-feira', () => {
    const w = world();
    const engine = new Engine(w);
    engine.execute({ type: 'advanceDays', days: 120 });
    const after = engine.snapshot();
    const changed = Object.values(w.players).filter((p) => after.players[p.id] && after.players[p.id]!.ability !== p.ability).length;
    expect(changed).toBeGreaterThan(50);
  });
});

describe('categorias de base', () => {
  it('assumir o clube traz a base, a política, a torcida e os jornalistas', () => {
    const engine = hired();
    const w = engine.snapshot();
    expect(w.life.academy.youths.length).toBeGreaterThanOrEqual(12);
    expect(w.life.politics?.goals).toHaveLength(2);
    expect(w.life.politics?.nextElection).toBeNull();
    expect(FAN_GROUPS.reduce((s, g) => s + (w.life.fans?.groups[g] ?? 0), 0)).toBe(100);
    expect(w.life.fans?.expectations.map((e) => e.kind)).toContain('keepIdol');
    expect(w.life.press.journalists.length).toBeGreaterThanOrEqual(5);
    expect(w.people.messages.some((m) => m.key === 'boardGoals')).toBe(true);
    const assoc = hired(ASSOCIATION).snapshot();
    expect(assoc.life.politics?.nextElection).not.toBeNull();
  });

  it('promover: só a partir dos 16; vira jogador do elenco com contrato e conta na meta', () => {
    let engine = hired();
    engine = edit(engine, (w) => {
      const ys = w.life.academy.youths;
      ys[0]!.birthDate = addDays(w.date, -(15 * 365 + 10));
      ys[1]!.birthDate = addDays(w.date, -(17 * 365 + 10));
      w.life.politics!.goals[0] = { kind: 'revealYouth', target: 2, baseline: 0, subjectId: null, status: 'open' };
    });
    const [y0, y1] = engine.snapshot().life.academy.youths;
    expect(code(engine.execute({ type: 'promoteYouth', youthId: y0!.id }))).toBe('tooYoung');
    expect(code(engine.execute({ type: 'promoteYouth', youthId: 'nope' }))).toBe('unknownYouth');
    const before = engine.query('squad')?.rows.length ?? 0;
    ok(engine.execute({ type: 'promoteYouth', youthId: y1!.id }));
    const w = engine.snapshot();
    const p = w.players[y1!.id];
    expect(p?.clubId).toBe(SAF);
    expect(p?.contract?.endDate).toBeGreaterThan(w.date);
    expect(w.life.academy.youths.some((y) => y.id === y1!.id)).toBe(false);
    expect(engine.query('squad')?.rows.length).toBe(before + 1);
    expect(engine.query('board')?.desired[0]?.progress).toBe(1);
    expect(engine.query('academy')?.promoted[0]?.playerId).toBe(y1!.id);
    expect(PRO_AGE).toBe(16);
  });

  it('nova geração em janeiro no Brasil, Copinha logo depois; quem chega aos 20 é dispensado', () => {
    let engine = hired();
    engine = edit(engine, (w) => {
      w.life.academy.intakeSeason = 2026;
      w.life.academy.youths[0]!.birthDate = addDays(w.date, -(20 * 365 - 20));
    });
    const before = engine.snapshot().life.academy.youths.length;
    engine.execute({ type: 'advanceTo', date: gameDate(2027, 2, 2) });
    const w = engine.snapshot();
    expect(w.life.academy.intakeSeason).toBe(2027);
    expect(w.life.academy.youths.length).toBeGreaterThan(before + 4);
    expect(w.life.academy.showcase?.season).toBe(2027);
    expect(w.life.academy.youths.some((y) => y.highlight)).toBe(true);
    expect(w.people.messages.some((m) => m.key === 'youthReleased')).toBe(true);
    expect(w.people.messages.some((m) => m.key === 'youthIntake')).toBe(true);
  });

  it('jovem visado por clube europeu pode ir embora de graça', () => {
    let engine = hired();
    const target = engine.snapshot().life.academy.youths[0]!.id;
    const europe = Object.values(engine.snapshot().clubs).find((c) => c.id !== SAF)!.id;
    engine = edit(engine, (w) => {
      const y = w.life.academy.youths.find((x) => x.id === target)!;
      y.potential = 160;
      y.birthDate = addDays(w.date, -(17 * 365));
      y.watchedBy = europe;
    });
    for (let i = 0; i < 12 && engine.snapshot().life.academy.youths.some((y) => y.id === target); i++) engine.execute({ type: 'advanceDays', days: 31 });
    const w = engine.snapshot();
    expect(w.life.academy.youths.some((y) => y.id === target)).toBe(false);
    expect(w.life.academy.lost.length + w.people.messages.filter((m) => m.key === 'youthReleased').length).toBeGreaterThan(0);
  });
});

describe('política', () => {
  it('limites e chances do conselho', () => {
    const ctx = { transferBudget: cents(1_000_000_000), balance: cents(2_000_000_000), autonomyCut: false };
    expect(needsApproval('transfer', cents(300_000_000), ctx)).toBe(false);
    expect(needsApproval('transfer', cents(500_000_000), ctx)).toBe(true);
    expect(needsApproval('transfer', cents(300_000_000), { ...ctx, autonomyCut: true })).toBe(true);
    expect(needsApproval('loan', cents(1), ctx)).toBe(true);
    const good = approvalChance('transfer', { board: 90, situationPct: 70, profile: 'ambitious', balance: cents(1) });
    const bad = approvalChance('transfer', { board: 10, situationPct: 30, profile: 'austere', balance: cents(-1) });
    expect(good).toBeGreaterThan(0.8);
    expect(bad).toBeLessThan(0.2);
    expect(oppositionChance(30, 20, 20)).toBeGreaterThan(oppositionChance(70, 80, 80));
  });

  it('empréstimo vai ao conselho; um conselho hostil costuma negar', () => {
    let engine = hired();
    engine = edit(engine, (w) => {
      w.career.relations.board = 0;
      w.life.politics!.situationPct = 10;
      w.life.politics!.president.profile = 'austere';
    });
    const results = Array.from({ length: 12 }, () => code(engine.execute({ type: 'takeLoan', amount: cents(10_000_000), months: 12 })));
    expect(results.filter((r) => r === 'boardRejected').length).toBeGreaterThan(6);
    const w = engine.snapshot();
    expect(w.life.politics!.approvals.length).toBe(12);
    expect(w.people.messages.some((m) => m.key === 'boardRejected')).toBe(true);
  });

  it('a mesma negociação não volta ao conselho com valor menor ou igual ao já decidido', () => {
    let engine = hired();
    const target = Object.values(engine.snapshot().players)
      .filter((p) => p.clubId && p.clubId !== SAF && !p.loan)
      .sort((a, b) => b.value - a.value)[0]!;
    ok(engine.execute({ type: 'startNegotiation', playerId: target.id, kind: 'transfer' }));
    engine = edit(engine, (w) => {
      w.career.relations.board = 0;
      w.life.politics!.situationPct = 5;
      w.clubs[SAF]!.finances.transferBudget = cents(w.market.negotiations[0]!.hidden.askFee * 1.2);
    });
    const n = engine.snapshot().market.negotiations[0]!;
    const bid = { fee: n.hidden.askFee, installments: 1, sellOnPct: 0, wageSharePct: 100 };
    for (let i = 0; i < 3; i++) engine.execute({ type: 'submitBid', negotiationId: n.id, bid });
    const approvals = engine.snapshot().life.politics!.approvals.filter((a) => a.ref === n.id);
    expect(approvals).toHaveLength(1);
  });

  it('eleição: campanha 45 dias antes, apoio uma vez só, novo mandato em 3 anos', () => {
    let engine = hired(ASSOCIATION);
    engine = edit(engine, (w) => {
      w.life.politics!.nextElection = addDays(w.date, 50);
    });
    expect(code(engine.execute({ type: 'supportCandidate', candidateId: null }))).toBe('noCampaign');
    engine.execute({ type: 'advanceDays', days: 7 });
    const board = engine.query('board');
    const campaign = board?.election?.campaign;
    expect(campaign?.candidates).toHaveLength(2);
    const incumbent = campaign!.candidates.find((c) => c.incumbent)!;
    const before = engine.snapshot().career.relations.president;
    ok(engine.execute({ type: 'supportCandidate', candidateId: incumbent.id }));
    expect(engine.snapshot().career.relations.president).toBeGreaterThan(before);
    expect(code(engine.execute({ type: 'supportCandidate', candidateId: incumbent.id }))).toBe('alreadyDecided');
    const electionDay = engine.snapshot().life.politics!.nextElection!;
    engine.execute({ type: 'advanceTo', date: addDays(electionDay, 1) });
    const w = engine.snapshot();
    expect(w.life.politics?.campaign).toBeNull();
    expect(w.life.politics!.nextElection!).toBeGreaterThan(electionDay + 3 * 365 - 5);
    expect(w.people.messages.some((m) => ['electionWon', 'electionLost', 'electionFired'].includes(m.key))).toBe(true);
  });

  it('presidente sem confiança corta a autonomia do diretor', () => {
    let engine = hired();
    engine = edit(engine, (w) => {
      w.career.relations.president = 12;
    });
    engine.execute({ type: 'advanceDays', days: 8 });
    const w = engine.snapshot();
    expect(w.life.politics?.autonomyCut).toBe(true);
    expect(engine.query('board')?.thresholds.transfer).toBeGreaterThan(0);
  });
});

describe('torcida e imprensa', () => {
  it('torcida irritada protesta; a chance cresce com a organizada', () => {
    expect(protestChance(60, 30)).toBe(0);
    expect(protestChance(10, 40)).toBeGreaterThan(protestChance(20, 10));
    let engine = hired();
    engine = edit(engine, (w) => {
      w.career.relations.fans = 2;
      w.life.fans!.groups.organized = 60;
    });
    for (let i = 0; i < 4 && !engine.snapshot().life.fans?.lastProtest; i++) {
      engine = edit(engine, (w) => {
        w.career.relations.fans = 2;
      });
      engine.execute({ type: 'advanceDays', days: 7 });
    }
    const w = engine.snapshot();
    expect(w.life.fans?.lastProtest).not.toBeNull();
    expect(w.life.press.news.some((n) => n.kind === 'protest')).toBe(true);
  });

  it('cada jogo do clube vira notícia e reação nas redes', () => {
    const engine = hired();
    for (let i = 0; i < 15 && !engine.snapshot().life.press.news.some((n) => n.kind === 'match'); i++) ok(engine.execute({ type: 'continue' }));
    const news = engine.query('news');
    expect(news?.items.some((n) => n.kind === 'match')).toBe(true);
    expect(news?.feed.length).toBeGreaterThan(0);
    expect(news?.items[0]?.journalist?.name).toBeTruthy();
  });

  it('vazamento sobe o preço pedido em 5%', () => {
    let engine = hired();
    const target = Object.values(engine.snapshot().players).find((p) => p.clubId && p.clubId !== SAF && !p.loan)!;
    ok(engine.execute({ type: 'startNegotiation', playerId: target.id, kind: 'transfer' }));
    engine = edit(engine, (w) => {
      w.career.director.communication = 1;
    });
    const ask = engine.snapshot().market.negotiations[0]!.hidden.askFee;
    expect(leakChance(1)).toBeGreaterThan(leakChance(20));
    for (let i = 0; i < 30 && !engine.snapshot().life.press.leaked.length; i++) {
      engine = edit(engine, (w) => {
        const n = w.market.negotiations[0]!;
        n.stage = 'club';
        n.outcome = null;
      });
      engine.execute({ type: 'advanceDays', days: 7 });
    }
    const w = engine.snapshot();
    expect(w.life.press.leaked).toContain(w.market.negotiations[0]!.id);
    expect(w.market.negotiations[0]!.hidden.askFee).toBe(Math.round(ask * 1.05));
    expect(w.life.press.news.some((n) => n.kind === 'leak' && n.truth === true)).toBe(true);
  });

  it('"Here we go": contratação recente gera curtidas e receita, uma vez só', () => {
    let engine = hired();
    const p = Object.values(engine.snapshot().players).find((x) => x.clubId === SAF)!;
    engine = edit(engine, (w) => {
      w.market.transfers.push({ date: w.date, playerId: p.id, fromClubId: 'baia-azul', toClubId: SAF, kind: 'transfer', fee: cents(100_000_000) });
    });
    expect(engine.query('news')?.announceable.map((a) => a.playerId)).toContain(p.id);
    const r = ok(engine.execute({ type: 'announceSigning', playerId: p.id }));
    const ev = r.events.find((e) => e.type === 'announced');
    expect(ev && ev.type === 'announced' && ev.income).toBeGreaterThan(0);
    expect(code(engine.execute({ type: 'announceSigning', playerId: p.id }))).toBe('notAnnounceable');
    const w = engine.snapshot();
    expect(w.life.press.feed.some((s) => s.author === 'club' && s.key === 'hereWeGoClub')).toBe(true);
    expect(w.finance.clubs[SAF]!.ledger.some((m) => (m.income['merchandising'] ?? 0) > 0)).toBe(true);
  });

  it('coletiva de imprensa: respostas mexem com torcida e reputação pública', () => {
    let engine = hired();
    engine = edit(engine, (w) => {
      w.people.meetings.push({
        id: 'cx',
        topic: 'pressCrisis',
        subjectId: null,
        playerId: null,
        createdOn: w.date,
        expiresOn: addDays(w.date, 3),
        status: 'open',
        step: 0,
        answers: [],
        effects: [],
        outcome: null,
      });
    });
    const view = engine.query('meeting', { meetingId: 'cx' });
    expect(view?.speaker).toBe('press');
    expect(view?.options).toEqual(['backCoach', 'demandMore', 'blameReferee', 'takeBlame']);
    const rep = engine.snapshot().life.press.publicRep;
    ok(engine.execute({ type: 'chooseOption', meetingId: 'cx', option: 'takeBlame' }));
    expect(engine.snapshot().life.press.publicRep).toBeGreaterThan(rep);
    expect(engine.query('meeting', { meetingId: 'cx' })?.effects.some((e) => e.target === 'publicRep')).toBe(true);
  });
});

describe('save v7', () => {
  it('save v6 ganha a estrutura e, ao abrir, a política e a base da carreira', () => {
    const engine = hired();
    const v6 = engine.snapshot() as Omit<WorldState, "life"> & { life?: unknown };
    delete v6.life;
    const r = openSave({ format: SAVE_FORMAT_ID, formatVersion: 6, world: v6 });
    if (!r.ok) throw new Error(`${r.error} ${r.detail ?? ''}`);
    expect(r.envelope.formatVersion).toBe(7);
    expect(r.migratedFrom).toBe(6);
    const reopened = new Engine(r.envelope.world);
    const w = reopened.snapshot();
    expect(Object.keys(w.life.facilities).length).toBe(Object.keys(w.clubs).length);
    expect(w.life.politics).not.toBeNull();
    expect(w.life.academy.youths.length).toBeGreaterThan(0);
  });
});
