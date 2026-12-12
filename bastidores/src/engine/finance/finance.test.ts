import { describe, expect, it } from 'vitest';
import { gameDate } from '../core/gameDate';
import { cents } from '../core/money';
import { Engine, createWorld } from '../engine';
import { openSave } from '../save/migrations';
import { SAVE_FORMAT_ID } from '../save/saveFormat';
import type { CommandResult } from '../commands/types';
import type { WorldState } from '../state/world';
import { loadGameData } from '../world/data';
import { LOAN_MONTHS, MIN_LOAN_CENTS } from './service';
import { monthKey } from './treasury';

const CAREER = 'riacho-grande';
const rules = loadGameData().financeRules['BRA']!;

function world(seed = 'financas'): WorldState {
  return createWorld({ seed, startYear: 2027 });
}

function hired(w: WorldState = world()): Engine {
  const engine = new Engine(w);
  ok(engine.execute({ type: 'takeJob', clubId: CAREER }));
  return engine;
}

/** Recria o motor a partir do save, depois de mexer no estado. */
function tweak(engine: Engine, change: (w: WorldState) => void): Engine {
  const w = engine.snapshot();
  change(w);
  return new Engine(w);
}

function ok(result: CommandResult): CommandResult & { ok: true } {
  if (!result.ok) throw new Error(`comando falhou: ${result.error.code}`);
  return result;
}

function code(result: CommandResult): string | null {
  return result.ok ? null : result.error.code;
}

function month(w: WorldState, clubId: string, y: number, m: number) {
  return w.finance.clubs[clubId]!.ledger.find((x) => x.month === monthKey(gameDate(y, m, 1)));
}

function broke(w: WorldState): void {
  w.clubs[CAREER]!.finances.balance = cents(-1_000_000_000_000);
}

describe('mundo financeiro', () => {
  it('todo clube começa com preços, sócios, patrocínios e a dívida histórica no balanço', () => {
    const w = world();
    for (const club of Object.values(w.clubs)) {
      const f = w.finance.clubs[club.id]!;
      expect(f.prices.ticket).toBeGreaterThanOrEqual(rules.ticket.minCents);
      expect(f.prices.ticket).toBeLessThanOrEqual(rules.ticket.maxCents);
      expect(f.members).toBeGreaterThan(0);
      expect(f.sponsors.some((s) => s.slot === 'master')).toBe(true);
      const loans = w.finance.loans.filter((l) => l.clubId === club.id).reduce((a, l) => a + l.outstanding, 0);
      expect(club.finances.debt).toBe(loans);
    }
  });

  it('é determinístico: mesma semente, mesmas finanças', () => {
    const a = hired(world('igual'));
    const b = hired(world('igual'));
    ok(a.execute({ type: 'advanceDays', days: 40 }));
    ok(b.execute({ type: 'advanceDays', days: 40 }));
    expect(a.snapshot().finance).toEqual(b.snapshot().finance);
  });
});

describe('ciclo do caixa', () => {
  it('salários saem toda segunda-feira, de jogadores e de funcionários', () => {
    const engine = hired();
    ok(engine.execute({ type: 'advanceDays', days: 1 }));
    expect(month(engine.snapshot(), CAREER, 2027, 1)?.expense['wages'] ?? 0).toBe(0);
    ok(engine.execute({ type: 'advanceTo', date: gameDate(2027, 1, 4) }));
    const jan = month(engine.snapshot(), CAREER, 2027, 1)!;
    expect(jan.expense['wages']).toBeGreaterThan(0);
    expect(jan.expense['staffWages']).toBeGreaterThan(0);
  });

  it('no dia 1 entram TV, patrocínio, sócios e camisas; saem operação e dívida', () => {
    const engine = hired();
    ok(engine.execute({ type: 'advanceTo', date: gameDate(2027, 2, 1) }));
    const feb = month(engine.snapshot(), CAREER, 2027, 2)!;
    for (const k of ['tv', 'sponsorship', 'membership', 'merchandising'] as const) expect(feb.income[k]).toBeGreaterThan(0);
    expect(feb.expense['operations']).toBeGreaterThan(0);
    expect(feb.expense['interest']).toBeGreaterThan(0);
  });

  it('a visão geral fecha com o livro e projeta 12 meses', () => {
    const engine = hired();
    ok(engine.execute({ type: 'advanceTo', date: gameDate(2027, 2, 2) }));
    const view = engine.query('financeOverview')!;
    expect(view.projection).toHaveLength(12);
    expect(view.months.at(-1)?.month).toBe(monthKey(gameDate(2027, 2, 1)));
    expect(view.balance).toBe(engine.snapshot().clubs[CAREER]!.finances.balance);
    expect(view.wages.ratio).toBeGreaterThan(0);
  });
});

describe('crise', () => {
  it('sem caixa, salário atrasa: moral cai, vestiário reage e chega um aviso', () => {
    const engine = tweak(hired(), broke);
    const before = engine.snapshot();
    ok(engine.execute({ type: 'advanceTo', date: gameDate(2027, 1, 4) }));
    const w = engine.snapshot();
    expect(w.finance.clubs[CAREER]!.arrears).toBeGreaterThan(0);
    expect(w.career.relations.dressingRoom).toBeLessThan(before.career.relations.dressingRoom);
    expect(w.people.messages.some((m) => m.key === 'wagesLate' && m.important)).toBe(true);
    expect(engine.query('summary').pending['finances']).toBeGreaterThan(0);
  });

  it('atraso longo: penhora das receitas e proibição de registrar jogadores', () => {
    const engine = tweak(hired(), broke);
    ok(engine.execute({ type: 'advanceTo', date: gameDate(2027, 4, 1) }));
    const f = engine.snapshot().finance.clubs[CAREER]!;
    expect(f.garnishPct).toBe(rules.arrears.garnishPct);
    expect(f.transferBan?.reason).toBe('ffp');
    const keys = engine.snapshot().people.messages.map((m) => m.key);
    expect(keys).toContain('garnishment');
    expect(keys).toContain('transferBan');
    const target = Object.values(engine.snapshot().players).find((p) => p.clubId && p.clubId !== CAREER)!;
    expect(code(engine.execute({ type: 'startNegotiation', playerId: target.id, kind: 'transfer' }))).toBe('transferBan');
  });

  it('parcela de transferência vencida há mais de 30 dias gera ban; paga, o ban cai', () => {
    const other = 'porto-mar';
    let engine = tweak(hired(), (w) => {
      w.finance.clubs[CAREER]!.overdue.push({
        fromClubId: CAREER,
        toClubId: Object.keys(w.clubs).find((id) => id !== CAREER) ?? other,
        amount: cents(1_000_000_000_000),
        dueDate: gameDate(2027, 1, 2),
        since: gameDate(2027, 1, 2),
      });
    });
    ok(engine.execute({ type: 'advanceTo', date: gameDate(2027, 3, 1) }));
    expect(engine.snapshot().finance.clubs[CAREER]!.transferBan?.reason).toBe('overdue');
    engine = tweak(engine, (w) => {
      for (const o of w.finance.clubs[CAREER]!.overdue) o.amount = cents(100);
    });
    ok(engine.execute({ type: 'advanceTo', date: gameDate(2027, 4, 1) }));
    const w = engine.snapshot();
    expect(w.finance.clubs[CAREER]!.overdue).toHaveLength(0);
    expect(w.finance.clubs[CAREER]!.transferBan).toBeNull();
    expect(w.people.messages.some((m) => m.key === 'banLifted')).toBe(true);
  });
});

describe('patrocínios', () => {
  it('assumir o clube traz propostas; aceitar fecha o espaço', () => {
    const engine = hired();
    const view = engine.query('sponsors')!;
    const slot = view.slots.find((s) => s.offers.length > 0)!;
    expect(slot).toBeDefined();
    const offer = slot.offers[0]!;
    ok(engine.execute({ type: 'acceptSponsor', offerId: offer.id }));
    const after = engine.query('sponsors')!.slots.find((s) => s.slot === slot.slot)!;
    expect(after.offers).toHaveLength(0);
    const deal = after.next ?? after.contract;
    expect(deal?.brand).toBe(offer.brand);
  });

  it('pedir mais: a marca sobe 10% ou desiste; só dá para pedir uma vez', () => {
    let raised = 0;
    let walked = 0;
    for (const seed of ['a', 'b', 'c', 'd', 'e', 'f']) {
      const engine = hired(world(seed));
      const offer = engine.query('sponsors')!.slots.flatMap((s) => s.offers)[0]!;
      const r = ok(engine.execute({ type: 'counterSponsor', offerId: offer.id }));
      const ev = r.events.find((e) => e.type === 'sponsorCountered');
      if (ev?.type === 'sponsorCountered' && ev.accepted) {
        raised++;
        const now = engine.query('sponsors')!.slots.flatMap((s) => s.offers).find((o) => o.id === offer.id)!;
        expect(now.annualValue).toBeGreaterThan(offer.annualValue);
        expect(code(engine.execute({ type: 'counterSponsor', offerId: offer.id }))).toBe('alreadyCountered');
      } else {
        walked++;
        expect(code(engine.execute({ type: 'acceptSponsor', offerId: offer.id }))).toBe('unknownOffer');
      }
    }
    expect(raised + walked).toBe(6);
  });

  it('recusar remove a proposta', () => {
    const engine = hired();
    const offer = engine.query('sponsors')!.slots.flatMap((s) => s.offers)[0]!;
    ok(engine.execute({ type: 'rejectSponsor', offerId: offer.id }));
    expect(engine.query('sponsors')!.slots.flatMap((s) => s.offers).some((o) => o.id === offer.id)).toBe(false);
  });
});

describe('dívida, antecipação e orçamento', () => {
  it('empréstimo: limites, entrada no caixa, parcela mensal e quitação', () => {
    let engine = hired();
    const terms = engine.query('financeOverview')!.loanTerms;
    expect(code(engine.execute({ type: 'takeLoan', amount: cents(MIN_LOAN_CENTS - 1), months: 12 }))).toBe('invalidAmount');
    expect(code(engine.execute({ type: 'takeLoan', amount: cents(terms.maxAmount + 10_000_000), months: 12 }))).toBe('loanRefused');
    expect(code(engine.execute({ type: 'takeLoan', amount: cents(MIN_LOAN_CENTS), months: 7 }))).toBe('invalidAmount');
    const before = engine.snapshot();
    ok(engine.execute({ type: 'takeLoan', amount: cents(MIN_LOAN_CENTS), months: LOAN_MONTHS[0] }));
    let w = engine.snapshot();
    expect(w.clubs[CAREER]!.finances.balance - before.clubs[CAREER]!.finances.balance).toBe(MIN_LOAN_CENTS);
    expect(w.clubs[CAREER]!.finances.debt - before.clubs[CAREER]!.finances.debt).toBe(MIN_LOAN_CENTS);
    expect(w.career.relations.board).toBeLessThan(before.career.relations.board);
    const loan = w.finance.loans.find((l) => l.kind === 'bank')!;
    ok(engine.execute({ type: 'advanceTo', date: gameDate(2027, 2, 1) }));
    w = engine.snapshot();
    const paid = w.finance.loans.find((l) => l.id === loan.id)!;
    expect(paid.outstanding).toBeLessThan(loan.outstanding);
    ok(engine.execute({ type: 'repayLoan', loanId: loan.id }));
    expect(engine.snapshot().finance.loans.some((l) => l.id === loan.id)).toBe(false);
    expect(code(engine.execute({ type: 'repayLoan', loanId: loan.id }))).toBe('unknownLoan');
    engine = tweak(engine, broke);
    const legacy = engine.snapshot().finance.loans.find((l) => l.clubId === CAREER)!;
    expect(code(engine.execute({ type: 'repayLoan', loanId: legacy.id }))).toBe('notEnoughCash');
  });

  it('antecipar TV: entra já com desconto, uma vez por temporada, e some dos meses seguintes', () => {
    const engine = hired();
    ok(engine.execute({ type: 'advanceTo', date: gameDate(2027, 2, 2) }));
    const quote = engine.query('financeOverview')!.advances.tv!;
    expect(quote.net).toBeLessThan(quote.gross);
    const before = engine.snapshot().clubs[CAREER]!.finances.balance;
    ok(engine.execute({ type: 'advanceRevenue', source: 'tv' }));
    expect(engine.snapshot().clubs[CAREER]!.finances.balance - before).toBe(quote.net);
    expect(code(engine.execute({ type: 'advanceRevenue', source: 'tv' }))).toBe('advanceUnavailable');
    ok(engine.execute({ type: 'advanceTo', date: gameDate(2027, 3, 2) }));
    expect(month(engine.snapshot(), CAREER, 2027, 3)?.income['tv'] ?? 0).toBe(0);
  });

  it('remanejar orçamento entre transferências e salários', () => {
    const engine = hired();
    const before = engine.snapshot().clubs[CAREER]!.finances;
    const weeks = rules.budget.reallocationWeeks;
    ok(engine.execute({ type: 'reallocateBudget', direction: 'toWage', amount: cents(weeks * 10_000) }));
    let after = engine.snapshot().clubs[CAREER]!.finances;
    expect(after.wageBudgetWeekly - before.wageBudgetWeekly).toBe(10_000);
    expect(before.transferBudget - after.transferBudget).toBe(weeks * 10_000);
    ok(engine.execute({ type: 'reallocateBudget', direction: 'toTransfer', amount: cents(10_000) }));
    after = engine.snapshot().clubs[CAREER]!.finances;
    expect(after.transferBudget).toBe(before.transferBudget);
    expect(code(engine.execute({ type: 'reallocateBudget', direction: 'toTransfer', amount: after.wageBudgetWeekly }))).toBe('wageBudgetExceeded');
    expect(code(engine.execute({ type: 'reallocateBudget', direction: 'toWage', amount: cents(0) }))).toBe('invalidAmount');
  });

  it('preços: fora da faixa é recusado; aumento forte irrita a torcida', () => {
    const engine = hired();
    expect(code(engine.execute({ type: 'setPrices', ticket: cents(rules.ticket.maxCents + 1) }))).toBe('invalidPrice');
    const before = engine.snapshot();
    const ticket = before.finance.clubs[CAREER]!.prices.ticket;
    ok(engine.execute({ type: 'setPrices', ticket: cents(Math.min(rules.ticket.maxCents, Math.round(ticket * 1.5))) }));
    const after = engine.snapshot();
    expect(after.career.relations.fans).toBeLessThan(before.career.relations.fans);
    expect(after.finance.clubs[CAREER]!.prices.ticket).toBeGreaterThan(ticket);
  });
});

describe('save', () => {
  it('v4 → v5: mundo sem finanças ganha finanças e segue jogando', () => {
    const w = world();
    const v4 = structuredClone(w) as Partial<WorldState>;
    delete v4.finance;
    const opened = openSave({ format: SAVE_FORMAT_ID, formatVersion: 4, world: v4 });
    expect(opened.ok).toBe(true);
    if (!opened.ok) return;
    const migrated = opened.envelope.world as WorldState;
    expect(migrated.finance).toEqual(w.finance);
    const engine = hired(migrated);
    ok(engine.execute({ type: 'advanceDays', days: 10 }));
    expect(engine.date).toBe(gameDate(2027, 1, 12));
  });
});
