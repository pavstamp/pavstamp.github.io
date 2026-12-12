import { addDays, daysInMonth, gameDate, toYmd, weekday, type GameDate } from '../core/gameDate';
import { cents, ZERO, type Cents } from '../core/money';
import type { AdvanceQuote, ClubRef, FinanceOverview, LoanQuote, SponsorDeal, SponsorsView } from '../commands/types';
import { EXPENSE_KINDS, INCOME_KINDS, SPONSOR_SLOTS, type ExpenseKind, type Fixture, type IncomeKind, type SponsorContract, type WorldState } from '../state/world';
import { amortizedPayment, operationsAnnual, prizeFor, referenceTicket, sponsorValue } from './rules';
import { LOAN_MONTHS, MIN_LOAN_CENTS, RENEWAL_WINDOW, type FinanceService } from './service';
import { monthKey } from './treasury';

export interface FinanceViewContext {
  readonly world: WorldState;
  readonly finance: FinanceService;
  clubRef(id: string): ClubRef;
  /** Jogos ainda não disputados do clube. */
  upcoming(clubId: string): readonly Fixture[];
  saleSharePct: number;
}

const WAGE_ALERT = 0.7;

function pct(bp: number): number {
  return Math.round(bp) / 100;
}

function deal(c: SponsorContract): SponsorDeal {
  return { brand: c.brand, annualValue: c.annualValue, startDate: c.startDate, endDate: c.endDate, bonus: c.bonus, royaltyPct: c.royaltyPct };
}

/** Segundas-feiras entre `from` e `to`, inclusive. */
function mondays(from: GameDate, to: GameDate): number {
  let n = 0;
  for (let d = from; d <= to; d = addDays(d, 1)) if (weekday(d) === 1) n++;
  return n;
}

export class FinanceViews {
  constructor(private readonly ctx: FinanceViewContext) {}

  private get world(): WorldState {
    return this.ctx.world;
  }

  overview(): FinanceOverview | null {
    const clubId = this.world.career.clubId;
    const club = clubId ? this.world.clubs[clubId] : undefined;
    const fin = this.ctx.finance;
    const f = clubId ? fin.state(clubId) : undefined;
    if (!clubId || !club || !f) return null;
    const rules = fin.rules(club);
    const today = this.world.date;
    const { year } = toYmd(today);

    // Folha ÷ receita.
    const wages = fin.weeklyWages(clubId);
    const weekly = cents(wages.players + wages.staff);
    const annual = cents(weekly * 52);
    const revenue = fin.recurringRevenue(clubId);
    const ratio = revenue > 0 ? annual / revenue : 1;

    // Livro-caixa: 12 meses e temporada.
    const byMonth = new Map(f.ledger.map((m) => [m.month, m]));
    const months: { month: number; income: Cents; expense: Cents }[] = [];
    for (let i = 11; i >= 0; i--) {
      const { year: y, month: mo } = toYmd(today);
      const idx = y * 12 + (mo - 1) - i;
      const key = Math.floor(idx / 12) * 100 + (idx % 12) + 1;
      const m = byMonth.get(key);
      const sum = (o: Record<string, Cents> | undefined, skip: string) => Object.entries(o ?? {}).reduce((a, [k, v]) => (k === skip ? a : a + v), 0);
      months.push({ month: key, income: cents(sum(m?.income, 'financing')), expense: cents(sum(m?.expense, 'debtPrincipal')) });
    }
    const income = Object.fromEntries(INCOME_KINDS.map((k) => [k, ZERO])) as Record<IncomeKind, Cents>;
    const expense = Object.fromEntries(EXPENSE_KINDS.map((k) => [k, ZERO])) as Record<ExpenseKind, Cents>;
    for (const m of f.ledger) {
      if (Math.floor(m.month / 100) !== year) continue;
      for (const [k, v] of Object.entries(m.income)) if (k in income) income[k as IncomeKind] = cents(income[k as IncomeKind] + v);
      for (const [k, v] of Object.entries(m.expense)) if (k in expense) expense[k as ExpenseKind] = cents(expense[k as ExpenseKind] + v);
    }
    const totalIncome = cents(Object.values(income).reduce((a, b) => a + b, 0));
    const totalExpense = cents(Object.values(expense).reduce((a, b) => a + b, 0));

    // Dívidas.
    const loans = this.world.finance.loans.filter((l) => l.clubId === clubId);
    const loansTotal = cents(loans.reduce((a, l) => a + l.outstanding, 0));
    const overdue = cents(f.overdue.reduce((a, o) => a + o.amount, 0));
    const installments = this.world.market.installments.filter((i) => i.fromClubId === clubId).sort((a, b) => a.dueDate - b.dueDate);
    const nextMonthStart = addDays(gameDate(year, toYmd(today).month, daysInMonth(year, toYmd(today).month)), 1);
    const nextLoan = loans.length ? { date: nextMonthStart, amount: cents(loans.reduce((a, l) => a + l.monthlyPayment, 0)), kind: 'loan' as const } : null;
    const nextInst = installments[0] ? { date: installments[0].dueDate, amount: installments[0].amount, kind: 'installment' as const } : null;
    const next = nextInst && (!nextLoan || nextInst.date < nextLoan.date) ? nextInst : nextLoan;

    const terms = fin.loanTerms(clubId);
    const quote = (s: 'tv' | 'sponsor'): AdvanceQuote | null => {
      const q = fin.advanceQuote(clubId, s);
      return q ? { months: q.months, gross: q.gross, net: q.net, discountPct: pct(q.discountBp) } : null;
    };
    const ffpRules = rules.ffpRegime;
    const metrics = fin.ffpMetrics(clubId);
    const gate = fin.expectedGate(clubId);

    return {
      balance: club.finances.balance,
      projection: this.projection(clubId),
      wages: { weekly, annual, revenue, ratio, alert: ratio > WAGE_ALERT },
      debt: { total: cents(loansTotal + overdue + f.arrears), loans: loansTotal, overdue, arrears: f.arrears, next },
      months,
      season: { year, income, expense, totalIncome, totalExpense },
      budget: {
        transfer: club.finances.transferBudget,
        wageWeekly: club.finances.wageBudgetWeekly,
        wageBillWeekly: wages.players,
        weeks: rules.budget.reallocationWeeks,
        saleSharePct: this.ctx.saleSharePct,
      },
      loans: loans.map((l) => ({
        id: l.id,
        kind: l.kind,
        principal: l.principal,
        outstanding: l.outstanding,
        monthlyPayment: l.monthlyPayment,
        annualRatePct: pct(l.annualRateBp),
        endDate: l.endDate,
      })),
      loanTerms: { maxAmount: terms.maxAmount, minAmount: cents(MIN_LOAN_CENTS), annualRatePct: pct(terms.annualRateBp), months: LOAN_MONTHS },
      advances: { tv: quote('tv'), sponsor: quote('sponsor') },
      prices: {
        ...f.prices,
        reference: { ticket: referenceTicket(rules, club.reputation), membership: cents(rules.membership.referenceCents), shirt: cents(rules.merch.referenceShirtCents) },
        bounds: {
          ticket: [cents(rules.ticket.minCents), cents(rules.ticket.maxCents)],
          membership: [cents(rules.membership.minCents), cents(rules.membership.maxCents)],
          shirt: [cents(rules.merch.minCents), cents(rules.merch.maxCents)],
        },
        attendanceAvg: f.attendance.season === this.world.season && f.attendance.matches > 0 ? Math.round(f.attendance.total / f.attendance.matches) : null,
        expectedAttendance: gate.attendance,
        capacity: club.stadium.capacity,
        members: f.members,
        shirtsMonthly: fin.monthlyShirts(clubId),
        royaltyPct: fin.royaltyPct(clubId),
      },
      ffp: {
        regime: ffpRules,
        status: f.ffp.status,
        arrearsDays: metrics.arrearsDays,
        overdueDays: metrics.overdueDays,
        squadCostRatio: metrics.revenue > 0 ? metrics.squadCost / metrics.revenue : null,
        losses: metrics.losses3y,
      },
      restrictions: {
        transferBan: f.transferBan,
        garnishPct: f.garnishPct,
        overdue: f.overdue.map((o) => ({ to: this.ctx.clubRef(o.toClubId), amount: o.amount, since: o.since })),
      },
    };
  }

  /**
   * Saldo previsto no fim dos próximos 12 meses: receitas e custos recorrentes,
   * jogos marcados, parcelas e empréstimos. Não inclui compras e vendas futuras.
   */
  private projection(clubId: string): { month: number; balance: Cents }[] {
    const fin = this.ctx.finance;
    const club = this.world.clubs[clubId];
    const f = fin.state(clubId);
    if (!club || !f) return [];
    const rules = fin.rules(club);
    const today = this.world.date;
    const wages = fin.weeklyWages(clubId);
    const weekly = wages.players + wages.staff;
    const tv = fin.monthlyTv(clubId);
    const gate = fin.expectedGate(clubId).gate;
    const ops = Math.round(operationsAnnual(rules, club.stadium.capacity, club.reputation) / 12);
    const members = f.members * f.prices.membership;
    const merch = Math.round((fin.monthlyShirts(clubId) * f.prices.shirt * fin.royaltyPct(clubId)) / 100);
    const fixtures = this.ctx.upcoming(clubId);
    const advances = this.world.finance.advances.filter((a) => a.clubId === clubId);
    const loans = this.world.finance.loans.filter((l) => l.clubId === clubId).map((l) => ({ ...l }));
    const installments = this.world.market.installments.filter((i) => i.fromClubId === clubId);
    const lastFixture = fixtures.length ? fixtures[fixtures.length - 1] : undefined;
    const prizePending = f.prizeSeason !== this.world.season && lastFixture !== undefined;

    let balance: number = club.finances.balance - f.overdue.reduce((a, o) => a + o.amount, 0) - f.arrears;
    const out: { month: number; balance: Cents }[] = [];
    const { year, month } = toYmd(today);
    for (let i = 0; i < 12; i++) {
      const idx = year * 12 + (month - 1) + i;
      const y = Math.floor(idx / 12);
      const mo = (idx % 12) + 1;
      const first = gameDate(y, mo, 1);
      const last = gameDate(y, mo, daysInMonth(y, mo));
      const from = i === 0 ? addDays(today, 1) : first;
      let flow = 0;
      if (i > 0) {
        if (!advances.some((a) => a.source === 'tv' && a.until >= first)) flow += tv;
        if (!advances.some((a) => a.source === 'sponsor' && a.until >= first)) {
          flow += Math.round(fin.activeSponsors(clubId, first).reduce((a, s) => a + s.annualValue, 0) / 12);
        }
        flow += members + merch - ops;
        for (const l of loans) {
          if (l.outstanding <= 0) continue;
          const interest = Math.round((l.outstanding * l.annualRateBp) / 10_000 / 12);
          const pay = Math.min(l.monthlyPayment, l.outstanding + interest);
          l.outstanding = cents(Math.max(0, l.outstanding - (pay - interest)));
          flow -= pay;
        }
      }
      flow -= weekly * mondays(from, last);
      for (const fx of fixtures) {
        if (fx.date < from || fx.date > last) continue;
        if (fx.homeId === clubId) flow += gate;
        else flow -= rules.operations.travelPerAwayCents;
      }
      for (const inst of installments) if (inst.dueDate >= from && inst.dueDate <= last) flow -= inst.amount;
      if (prizePending && lastFixture && lastFixture.date >= from && lastFixture.date <= last) flow += prizeFor(rules, fin.positionOf(clubId), fin.tierOf(clubId));
      balance += flow;
      out.push({ month: monthKey(first), balance: cents(Math.round(balance)) });
    }
    return out;
  }

  sponsors(): SponsorsView | null {
    const clubId = this.world.career.clubId;
    const club = clubId ? this.world.clubs[clubId] : undefined;
    const fin = this.ctx.finance;
    const f = clubId ? fin.state(clubId) : undefined;
    if (!clubId || !club || !f) return null;
    const today = this.world.date;
    const rules = fin.rules(club);
    const active = fin.activeSponsors(clubId);
    return {
      slots: SPONSOR_SLOTS.map((slot) => {
        const current = active.find((c) => c.slot === slot) ?? null;
        const upcoming = f.sponsors.find((c) => c.slot === slot && c.startDate > today) ?? null;
        return {
          slot,
          contract: current ? { ...deal(current), endingSoon: current.endDate - today <= RENEWAL_WINDOW && !upcoming } : null,
          next: upcoming ? deal(upcoming) : null,
          offers: this.world.finance.offers
            .filter((o) => o.slot === slot)
            .map((o) => ({ ...deal(o), id: o.id, years: o.years, expiresOn: o.expiresOn, countered: o.countered })),
          reference: sponsorValue(rules, slot, club.reputation),
        };
      }),
      annualTotal: cents(active.reduce((a, c) => a + c.annualValue, 0)),
      shirtsMonthly: fin.monthlyShirts(clubId),
    };
  }

  loanQuote(amount: Cents, months: number): LoanQuote | null {
    const clubId = this.world.career.clubId;
    if (!clubId || !Number.isSafeInteger(amount) || amount <= 0 || !(LOAN_MONTHS as readonly number[]).includes(months)) return null;
    const terms = this.ctx.finance.loanTerms(clubId);
    const payment = amortizedPayment(amount, terms.annualRateBp, months);
    return {
      amount,
      months,
      annualRatePct: pct(terms.annualRateBp),
      monthlyPayment: payment,
      totalInterest: cents(Math.max(0, payment * months - amount)),
      allowed: amount >= MIN_LOAN_CENTS && amount <= terms.maxAmount,
    };
  }
}
