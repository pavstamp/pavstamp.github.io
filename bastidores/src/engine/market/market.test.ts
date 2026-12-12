import { describe, expect, it } from 'vitest';
import { addDays, gameDate, toYmd } from '../core/gameDate';
import { cents } from '../core/money';
import { Engine, createWorld } from '../engine';
import { openSave } from '../save/migrations';
import { SAVE_FORMAT_ID } from '../save/saveFormat';
import type { CommandResult } from '../commands/types';
import type { Player, WorldState } from '../state/world';
import { MAX_SQUAD, MIN_SQUAD } from './contracts';
import { agentFee } from '../people/agents';

const CAREER = 'riacho-grande';

function career(seed = 'mercado'): Engine {
  const engine = new Engine(createWorld({ seed, startYear: 2027 }));
  expect(engine.execute({ type: 'takeJob', clubId: CAREER }).ok).toBe(true);
  return engine;
}

function ok(result: CommandResult): CommandResult & { ok: true } {
  if (!result.ok) throw new Error(`comando falhou: ${result.error.code}`);
  return result;
}

const errorOf = (result: CommandResult) => (result.ok ? null : result.error.code);

/** Reserva barato de um clube da IA: fácil de vender. */
function cheapTarget(w: WorldState): Player {
  const pool = Object.values(w.players).filter((p) => p.clubId && p.clubId !== CAREER && p.contract && p.contract.endDate > addDays(w.date, 400));
  const rankOf = (p: Player) => pool.filter((o) => o.clubId === p.clubId && o.ability > p.ability).length;
  return pool.filter((p) => rankOf(p) >= 18 && p.value < 200_000_000).sort((a, b) => b.ability - a.ability)[0] as Player;
}

function openNegotiation(engine: Engine, playerId: string, kind: 'transfer' | 'loan' | 'precontract' | 'renewal') {
  const r = ok(engine.execute({ type: 'startNegotiation', playerId, kind }));
  const ev = r.events.find((e) => e.type === 'negotiationUpdated');
  if (!ev || ev.type !== 'negotiationUpdated') throw new Error('sem negociação');
  const n = engine.snapshot().market.negotiations.find((x) => x.id === ev.negotiationId)!;
  return { id: n.id, hidden: n.hidden, reaction: ev.reaction };
}

describe('mercado: compra completa', () => {
  it('proposta no mínimo, termos aceitos: o jogador muda de clube e o dinheiro anda', () => {
    const engine = career();
    const before = engine.snapshot();
    const target = cheapTarget(before);
    const sellerId = target.clubId!;
    const n = openNegotiation(engine, target.id, 'transfer');
    expect(n.reaction).toBe('opened');

    const bid = ok(engine.execute({ type: 'submitBid', negotiationId: n.id, bid: { fee: n.hidden.minFee, installments: 2, sellOnPct: 0, wageSharePct: 100 } }));
    const reaction = bid.events.find((e) => e.type === 'negotiationUpdated');
    // Com duas parcelas o valor efetivo cai; se o clube contrapropuser, aceitamos.
    if (reaction?.type === 'negotiationUpdated' && reaction.reaction === 'countered') ok(engine.execute({ type: 'acceptCounter', negotiationId: n.id }));
    let view = engine.query('negotiation', { negotiationId: n.id })!;
    if (view.outcome === 'refused') return; // o jogador pode não querer vir: regra coberta em outro teste
    expect(view.stage).toBe('player');
    const fee = view.agreed!.fee;
    // Comissão do agente (Fase 3): percentual sobre a taxa e o primeiro ano de salário.
    const commission = view.agent ? agentFee(view.agent.commissionPct, fee, n.hidden.askWage) : 0;

    const signed = ok(
      engine.execute({ type: 'submitTerms', negotiationId: n.id, terms: { wageWeekly: n.hidden.askWage, signingBonus: cents(0), years: n.hidden.minYears, releaseClause: null } }),
    );
    expect(signed.events.map((e) => e.type)).toContain('transferCompleted');
    view = engine.query('negotiation', { negotiationId: n.id })!;
    expect(view.outcome).toBe('signed');

    const after = engine.snapshot();
    const p = after.players[target.id]!;
    expect(p.clubId).toBe(CAREER);
    expect(p.contract!.wageWeekly).toBe(n.hidden.askWage);
    const first = Math.ceil(fee / 2);
    expect(before.clubs[CAREER]!.finances.balance - after.clubs[CAREER]!.finances.balance).toBe(first + commission);
    expect(after.clubs[sellerId]!.finances.balance - before.clubs[sellerId]!.finances.balance).toBe(first);
    expect(before.clubs[CAREER]!.finances.transferBudget - after.clubs[CAREER]!.finances.transferBudget).toBe(fee);
    expect(after.market.installments).toEqual([{ dueDate: gameDate(2027, 7, 2), fromClubId: CAREER, toClubId: sellerId, amount: fee - first }]);
    expect(after.market.transfers.at(-1)).toMatchObject({ playerId: target.id, fromClubId: sellerId, toClubId: CAREER, kind: 'transfer', fee });

    // A segunda parcela cai seis meses depois.
    const sellerBefore = engine.snapshot().clubs[sellerId]!.finances.balance;
    engine.execute({ type: 'advanceTo', date: gameDate(2027, 7, 2) });
    const late = engine.snapshot();
    expect(late.market.installments).toEqual([]);
    expect(late.clubs[sellerId]!.finances.balance - sellerBefore).toBeGreaterThanOrEqual(fee - first - 1);
  });

  it('a negociação nunca mostra os limites secretos à interface', () => {
    const engine = career();
    const n = openNegotiation(engine, cheapTarget(engine.snapshot()).id, 'transfer');
    const json = JSON.stringify(engine.query('negotiation', { negotiationId: n.id }));
    expect(json).not.toContain('hidden');
    expect(json).not.toContain('minFee');
    expect(json).not.toContain('interest');
  });

  it('três propostas baixas encerram a conversa', () => {
    const engine = career();
    const n = openNegotiation(engine, cheapTarget(engine.snapshot()).id, 'transfer');
    let last: CommandResult | null = null;
    for (let i = 0; i < 3; i++) {
      last = engine.execute({ type: 'submitBid', negotiationId: n.id, bid: { fee: cents(Math.round(n.hidden.minFee * 0.7)), installments: 1, sellOnPct: 0, wageSharePct: 100 } });
      if (!last.ok) break;
    }
    expect(engine.query('negotiation', { negotiationId: n.id })!.outcome).toBe('brokenOff');
    expect(errorOf(engine.execute({ type: 'submitBid', negotiationId: n.id, bid: { fee: n.hidden.askFee, installments: 1, sellOnPct: 0, wageSharePct: 100 } }))).toBe(
      'negotiationClosed',
    );
  });

  it('verba e teto salarial limitam propostas e termos', () => {
    const engine = career();
    const w = engine.snapshot();
    const n = openNegotiation(engine, cheapTarget(w).id, 'transfer');
    const over = cents(w.clubs[CAREER]!.finances.transferBudget + 100);
    expect(errorOf(engine.execute({ type: 'submitBid', negotiationId: n.id, bid: { fee: over, installments: 1, sellOnPct: 0, wageSharePct: 100 } }))).toBe(
      'transferBudgetExceeded',
    );
    expect(errorOf(engine.execute({ type: 'submitTerms', negotiationId: n.id, terms: { wageWeekly: cents(100), signingBonus: cents(0), years: 1, releaseClause: null } }))).toBe(
      'wrongStage',
    );
    expect(errorOf(engine.execute({ type: 'startNegotiation', playerId: cheapTarget(w).id, kind: 'transfer' }))).toBe('negotiationExists');
  });
});

describe('mercado: janela, livres, pré-contrato e renovação', () => {
  it('fora da janela só livres e pré-contratos', () => {
    const engine = career();
    engine.execute({ type: 'advanceTo', date: gameDate(2027, 4, 1) });
    const w = engine.snapshot();
    expect(engine.query('summary').window).toEqual({ open: false, closesOn: null, opensOn: gameDate(2027, 7, 1) });
    expect(errorOf(engine.execute({ type: 'startNegotiation', playerId: cheapTarget(w).id, kind: 'transfer' }))).toBe('windowClosed');

    const free = Object.values(w.players).find((p) => !p.clubId)!;
    const n = openNegotiation(engine, free.id, 'transfer');
    const neg = engine.snapshot().market.negotiations.find((x) => x.id === n.id)!;
    expect(neg.kind).toBe('free');
    expect(['opened', 'refused']).toContain(n.reaction);

    const longDeal = Object.values(w.players).find((p) => p.clubId && p.clubId !== CAREER && p.contract!.endDate > gameDate(2028, 1, 1))!;
    expect(errorOf(engine.execute({ type: 'startNegotiation', playerId: longDeal.id, kind: 'precontract' }))).toBe('tooEarly');
  });

  it('livre assinado chega na hora, mesmo com a janela fechada', () => {
    const engine = career('livres');
    engine.execute({ type: 'advanceTo', date: gameDate(2027, 4, 1) });
    const free = Object.values(engine.snapshot().players)
      .filter((p) => !p.clubId)
      .sort((a, b) => b.ability - a.ability);
    for (const p of free) {
      const n = openNegotiation(engine, p.id, 'transfer');
      if (n.reaction === 'refused') continue;
      ok(engine.execute({ type: 'submitTerms', negotiationId: n.id, terms: { wageWeekly: n.hidden.askWage, signingBonus: cents(0), years: n.hidden.minYears, releaseClause: null } }));
      const after = engine.snapshot().players[p.id]!;
      expect(after.clubId).toBe(CAREER);
      expect(after.contract!.endDate).toBeGreaterThan(engine.date);
      return;
    }
    throw new Error('nenhum livre aceitou conversar');
  });

  it('pré-contrato: o jogador chega no dia seguinte ao fim do contrato', () => {
    const engine = career('pre');
    engine.execute({ type: 'advanceTo', date: gameDate(2027, 7, 10) });
    const candidates = Object.values(engine.snapshot().players).filter(
      (p) => p.clubId && p.clubId !== CAREER && !p.loan && p.contract!.endDate === gameDate(2027, 12, 31),
    );
    for (const p of candidates) {
      const n = openNegotiation(engine, p.id, 'precontract');
      if (n.reaction === 'refused') continue;
      ok(engine.execute({ type: 'submitTerms', negotiationId: n.id, terms: { wageWeekly: n.hidden.askWage, signingBonus: cents(0), years: n.hidden.maxYears, releaseClause: null } }));
      const w = engine.snapshot();
      if (w.players[p.id]!.clubId === CAREER) throw new Error('chegou cedo demais');
      expect(w.market.pendingMoves).toHaveLength(1);
      expect(engine.query('contracts').find((r) => r.id === p.id)?.incoming).toBe(gameDate(2028, 1, 1));
      engine.execute({ type: 'advanceTo', date: gameDate(2028, 1, 1) });
      // A IA pode ter comprado o jogador antes; se não, ele é seu.
      const end = engine.snapshot();
      if (end.market.pendingMoves.length === 0 && end.market.transfers.some((t) => t.playerId === p.id && t.toClubId === CAREER)) {
        expect(end.players[p.id]!.clubId).toBe(CAREER);
        expect(end.players[p.id]!.contract!.endDate).toBeGreaterThan(gameDate(2028, 12, 30));
      }
      return;
    }
    throw new Error('ninguém aceitou pré-contrato');
  });

  it('renovação estende o contrato ou é recusada, com espera para tentar de novo', () => {
    const engine = career();
    const own = Object.values(engine.snapshot().players).filter((p) => p.clubId === CAREER);
    let signed = 0;
    let refused = 0;
    for (const p of own) {
      const n = openNegotiation(engine, p.id, 'renewal');
      if (n.reaction === 'refused') {
        refused++;
        expect(errorOf(engine.execute({ type: 'startNegotiation', playerId: p.id, kind: 'renewal' }))).toBe('tooSoon');
        continue;
      }
      const r = engine.execute({
        type: 'submitTerms',
        negotiationId: n.id,
        terms: { wageWeekly: n.hidden.askWage, signingBonus: cents(0), years: n.hidden.maxYears, releaseClause: cents(50_000_000_00) },
      });
      if (!r.ok) {
        expect(r.error.code).toBe('wageBudgetExceeded');
        continue;
      }
      const after = engine.snapshot().players[p.id]!;
      expect(after.contract!.releaseClause).toBe(cents(50_000_000_00));
      expect(after.contract!.endDate).toBe(gameDate(2027 + n.hidden.maxYears - 1, 12, 31));
      signed++;
    }
    expect(signed).toBeGreaterThan(0);
    expect(signed + refused).toBeGreaterThan(own.length / 2);
  });
});

describe('mercado: empréstimos, vendas e rescisões', () => {
  it('empréstimo: chega na hora e volta ao clube de origem no fim do ano', () => {
    const engine = career('emprestimo');
    const target = cheapTarget(engine.snapshot());
    const parent = target.clubId!;
    const n = openNegotiation(engine, target.id, 'loan');
    const r = ok(engine.execute({ type: 'submitBid', negotiationId: n.id, bid: { fee: n.hidden.minFee, installments: 1, sellOnPct: 0, wageSharePct: 100 } }));
    const view = engine.query('negotiation', { negotiationId: n.id })!;
    if (view.outcome === 'refused') return;
    expect(r.events.map((e) => e.type)).toContain('transferCompleted');
    let w = engine.snapshot();
    expect(w.players[target.id]).toMatchObject({ clubId: CAREER, loan: { parentClubId: parent, until: gameDate(2027, 12, 31), wageSharePct: 100 } });
    expect(engine.query('contracts').find((c) => c.id === target.id)?.loan?.direction).toBe('in');
    engine.execute({ type: 'advanceTo', date: gameDate(2028, 1, 1) });
    w = engine.snapshot();
    expect(w.players[target.id]!.loan).toBeNull();
    // Volta ao dono (ou fica livre, se o contrato também acabou).
    expect([parent, null]).toContain(w.players[target.id]!.clubId);
  });

  it('jogador listado recebe proposta da IA; aceitar vende e o caixa sobe', () => {
    const engine = career('venda');
    const squad = Object.values(engine.snapshot().players).filter((p) => p.clubId === CAREER);
    for (const p of squad.slice(0, 8)) ok(engine.execute({ type: 'setListing', playerId: p.id, transfer: true, loan: false }));
    let offerId: string | null = null;
    while (!offerId && engine.date < gameDate(2027, 3, 1)) {
      const r = ok(engine.execute({ type: 'advanceDays', days: 7 }));
      const ev = r.events.find((e) => e.type === 'offerReceived');
      if (ev?.type === 'offerReceived') offerId = ev.offerId;
    }
    expect(offerId).not.toBeNull();
    const offer = engine.query('offers').find((o) => o.id === offerId)!;
    expect(offer.status).toBe('pending');
    expect(JSON.stringify(offer)).not.toContain('maxFee');
    const before = engine.snapshot().clubs[CAREER]!.finances.balance;
    const res = ok(engine.execute({ type: 'respondOffer', offerId: offerId!, action: 'accept' }));
    const status = res.events.find((e) => e.type === 'offerUpdated');
    if (status?.type === 'offerUpdated' && status.status === 'playerRefused') return;
    const after = engine.snapshot();
    expect(after.players[offer.player.id]!.clubId).toBe(offer.from.id);
    expect(after.clubs[CAREER]!.finances.balance - before).toBe(offer.bid.fee);
    expect(after.market.listings[offer.player.id]).toBeUndefined();
  });

  it('rescisão cobra a multa e deixa o jogador livre', () => {
    const engine = career();
    const w = engine.snapshot();
    const p = Object.values(w.players).find((x) => x.clubId === CAREER)!;
    const cost = engine.query('player', { playerId: p.id })!.market.releaseCost!;
    expect(cost).toBeGreaterThan(0);
    ok(engine.execute({ type: 'releasePlayer', playerId: p.id }));
    const after = engine.snapshot();
    expect(after.players[p.id]).toMatchObject({ clubId: null, contract: null });
    expect(w.clubs[CAREER]!.finances.balance - after.clubs[CAREER]!.finances.balance).toBe(cost);
  });

  it('contratos vencidos em 31/12 viram jogadores livres', () => {
    const engine = career();
    const expiring = Object.values(engine.snapshot().players).filter((p) => p.clubId && !p.loan && p.contract!.endDate === gameDate(2027, 12, 31));
    expect(expiring.length).toBeGreaterThan(0);
    engine.execute({ type: 'advanceTo', date: gameDate(2027, 12, 30) });
    engine.execute({ type: 'advanceTo', date: gameDate(2028, 1, 1) });
    const w = engine.snapshot();
    const stillUnder = Object.values(w.players).filter((p) => p.clubId && p.contract && p.contract.endDate < w.date && !p.loan);
    expect(stillUnder).toEqual([]);
    expect(w.market.transfers.some((t) => t.kind === 'expired')).toBe(true);
  });
});

describe('mercado: IA, olheiros e valores', () => {
  it('a IA renova a maioria dos contratos três semanas antes do fim, na mesma data do ano', () => {
    const w = createWorld({ seed: 'renova', startYear: 2027 });
    const end = addDays(w.date, 23);
    const ai = Object.values(w.players).filter((p) => p.clubId && p.clubId !== CAREER && !p.loan && p.contract);
    for (const p of ai) p.contract!.endDate = end;
    const mine = Object.values(w.players).filter((p) => p.clubId === CAREER && p.contract);
    for (const p of mine) p.contract!.endDate = end;
    const engine = new Engine(w);
    expect(engine.execute({ type: 'takeJob', clubId: CAREER }).ok).toBe(true);
    const before = new Map(ai.map((p) => [p.id, p.contract!.wageWeekly]));
    engine.execute({ type: 'advanceDays', days: 3 });
    const after = engine.snapshot();
    // Quem mudou de clube na janela fica de fora da conta.
    const stayed = ai.filter((p) => after.players[p.id]!.clubId === p.clubId);
    const renewed = stayed.filter((p) => after.players[p.id]!.contract!.endDate > end);
    expect(renewed.length / stayed.length).toBeGreaterThan(0.6);
    expect(renewed.length).toBeLessThan(stayed.length);
    for (const p of renewed) {
      const c = after.players[p.id]!.contract!;
      expect(toYmd(c.endDate)).toMatchObject({ month: toYmd(end).month, day: toYmd(end).day });
      expect(c.wageWeekly).toBeGreaterThanOrEqual(before.get(p.id)! - 5_000);
    }
    // O clube do jogador não renova sozinho: isso é trabalho do diretor.
    for (const p of mine) expect(after.players[p.id]!.contract!.endDate).toBe(end);
  });

  it('a IA contrata na janela, respeitando elencos e verbas', () => {
    const engine = career('ia');
    engine.execute({ type: 'advanceTo', date: gameDate(2027, 3, 10) });
    const w = engine.snapshot();
    const moves = w.market.transfers.filter((t) => t.kind === 'transfer' || t.kind === 'free');
    expect(moves.length).toBeGreaterThan(5);
    for (const t of moves) expect(t.date).toBeLessThanOrEqual(gameDate(2027, 3, 7));
    for (const c of Object.values(w.clubs)) {
      const size = Object.values(w.players).filter((p) => p.clubId === c.id).length;
      expect(size).toBeLessThanOrEqual(MAX_SQUAD);
      expect(size).toBeGreaterThanOrEqual(MIN_SQUAD);
      expect(c.finances.transferBudget).toBeGreaterThanOrEqual(0);
    }
  });

  it('olheiro: custa, leva uma semana e revela os atributos; no máximo três ao mesmo tempo', () => {
    const engine = career();
    const others = Object.values(engine.snapshot().players).filter((p) => p.clubId && p.clubId !== CAREER);
    const target = others[0]!;
    const before = engine.query('player', { playerId: target.id })!;
    expect(before.knowledge).toBe(0);
    expect(before.attributes.pace[1] - before.attributes.pace[0]).toBeGreaterThan(0);
    expect(before.personality).toBeNull();
    const balance = engine.snapshot().clubs[CAREER]!.finances.balance;
    ok(engine.execute({ type: 'scoutPlayer', playerId: target.id }));
    expect(errorOf(engine.execute({ type: 'scoutPlayer', playerId: target.id }))).toBe('alreadyScouting');
    ok(engine.execute({ type: 'scoutPlayer', playerId: others[1]!.id }));
    ok(engine.execute({ type: 'scoutPlayer', playerId: others[2]!.id }));
    expect(errorOf(engine.execute({ type: 'scoutPlayer', playerId: others[3]!.id }))).toBe('scoutsBusy');
    expect(balance - engine.snapshot().clubs[CAREER]!.finances.balance).toBe(3 * 300_000);

    const r = ok(engine.execute({ type: 'advanceDays', days: 7 }));
    expect(r.events.filter((e) => e.type === 'scoutReport')).toHaveLength(3);
    const after = engine.query('player', { playerId: target.id })!;
    expect(after.knowledge).toBe(100);
    expect(after.attributes.pace).toEqual([target.attributes.pace, target.attributes.pace]);
    expect(after.grade).not.toBeNull();
    expect(engine.query('scouting').reports.length).toBeGreaterThanOrEqual(3);
  });

  it('enfrentar um time ensina sobre os jogadores dele', () => {
    const engine = career();
    for (let guard = 0; guard < 30; guard++) {
      const r = engine.execute({ type: 'continue' });
      if (r.ok && r.events.some((e) => e.type === 'matchPlayed' && e.involvesCareerClub)) break;
    }
    const w = engine.snapshot();
    const known = Object.entries(w.market.knowledge).filter(([, k]) => k > 0);
    expect(known.length).toBeGreaterThanOrEqual(11);
    for (const [, k] of known) expect(k).toBeLessThanOrEqual(60);
  });

  it('valores são recalculados todo dia 1', () => {
    const engine = career();
    const before = engine.snapshot();
    engine.execute({ type: 'advanceTo', date: gameDate(2027, 5, 1) });
    const after = engine.snapshot();
    let changed = 0;
    for (const p of Object.values(after.players)) {
      expect(Number.isSafeInteger(p.value)).toBe(true);
      if (before.players[p.id] && before.players[p.id]!.value !== p.value) changed++;
    }
    expect(changed).toBeGreaterThan(20);
  });

  it('busca filtra por posição, idade e livres, sem incluir o próprio elenco', () => {
    const engine = career();
    const res = engine.query('marketSearch', { position: 'ST', ageMax: 23 });
    expect(res.rows.length).toBeGreaterThan(0);
    for (const r of res.rows) {
      expect(r.positions).toContain('ST');
      expect(r.age).toBeLessThanOrEqual(23);
      expect(r.club?.id).not.toBe(CAREER);
    }
    const free = engine.query('marketSearch', { clubId: 'free' });
    expect(free.total).toBe(60);
    for (const r of free.rows) expect(r.club).toBeNull();
  });

  it('lista de observação e pendências na barra lateral', () => {
    const engine = career();
    const target = cheapTarget(engine.snapshot());
    ok(engine.execute({ type: 'setShortlist', playerId: target.id, on: true }));
    expect(engine.query('shortlist').map((r) => r.id)).toEqual([target.id]);
    openNegotiation(engine, target.id, 'transfer');
    expect(engine.query('summary').pending['market']).toBe(1);
    ok(engine.execute({ type: 'setShortlist', playerId: target.id, on: false }));
    expect(engine.query('shortlist')).toEqual([]);
  });

  it('é determinístico: os mesmos comandos dão o mesmo mundo', () => {
    const run = () => {
      const engine = career('det');
      engine.execute({ type: 'advanceTo', date: gameDate(2027, 2, 20) });
      const n = openNegotiation(engine, cheapTarget(engine.snapshot()).id, 'transfer');
      engine.execute({ type: 'submitBid', negotiationId: n.id, bid: { fee: n.hidden.minFee, installments: 1, sellOnPct: 0, wageSharePct: 100 } });
      engine.execute({ type: 'advanceTo', date: gameDate(2027, 8, 1) });
      return engine.snapshot();
    };
    expect(run()).toEqual(run());
  });
});

describe('migração v2 → v3', () => {
  it('acrescenta mercado, livres e campos novos a um save antigo', () => {
    const world = createWorld({ seed: 'velho', startYear: 2027 }) as Partial<WorldState> & WorldState;
    const v2 = structuredClone(world) as unknown as Record<string, unknown> & { players: Record<string, Record<string, unknown>> };
    delete v2['market'];
    for (const [id, p] of Object.entries(v2.players)) {
      if (p['clubId'] === null) delete v2.players[id];
      else {
        delete p['loan'];
        delete p['sellOn'];
      }
    }
    const result = openSave({ format: SAVE_FORMAT_ID, formatVersion: 2, world: v2 });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.migratedFrom).toBe(2);
    const w = result.envelope.world;
    expect(w.market.negotiations).toEqual([]);
    expect(Object.values(w.players).filter((p) => !p.clubId)).toHaveLength(60);
    expect(Object.values(w.players).every((p) => p.loan === null && p.sellOn === null)).toBe(true);
    new Engine(w).execute({ type: 'advanceDays', days: 10 });
  });
});
