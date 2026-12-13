import { addDays, diffDays, gameDate, toYmd, weekday, type GameDate } from '../core/gameDate';
import { add, cents, sub, ZERO, type Cents } from '../core/money';
import { Rng } from '../core/rng';
import type { CommandMap, DomainEvent, EngineErrorCode } from '../commands/types';
import type { FinanceRules } from '../data/schemas';
import type { GameData } from '../world/data';
import { AI_FAN_MOOD, makeContract, pickBrand, rulesFor, syncDebt } from '../world/financeInit';
import type {
  Club,
  ClubFinance,
  Fixture,
  Installment,
  Loan,
  MatchReport,
  MessageParams,
  MessageSender,
  Player,
  RelationKey,
  SponsorOffer,
  WorldState,
} from '../state/world';
import { SPONSOR_SLOTS } from '../state/world';
import {
  advanceDiscountBp,
  amortizedPayment,
  crowdDemand,
  ffpStatus,
  loanLimit,
  loanRateBp,
  merchIncome,
  monthlyInterest,
  monthlyShirts,
  nextMembers,
  operationsAnnual,
  tierScale,
  overdraftLimit,
  priceFactor,
  prizeFor,
  referenceTicket,
  roundTo,
  sponsorValue,
  starFactor,
  targetMembers,
  transferToWage,
  tvAnnual,
  wageToTransfer,
  type FfpMetrics,
} from './rules';
import type { Treasury } from './treasury';

export type FinanceResult = { readonly ok: true; readonly events: DomainEvent[] } | { readonly ok: false; readonly code: EngineErrorCode };
const fail = (code: EngineErrorCode): FinanceResult => ({ ok: false, code });
const done = (events: DomainEvent[] = []): FinanceResult => ({ ok: true, events });

/** Prazos de empréstimo oferecidos pelo banco (meses). */
export const LOAN_MONTHS = [12, 24, 36, 48] as const;
export const MIN_LOAN_CENTS = 10_000_000;
/** Variação de preço que a torcida nota (10%). */
const PRICE_NOTICE = 0.1;
/** Patrocínio: proposta vale por 21 dias; contrato perto do fim (90 dias) já recebe propostas. */
export const OFFER_DAYS = 21;
export const RENEWAL_WINDOW = 90;
export const OFFERS_PER_SLOT = 2;
/** Pedir mais: +10% se a marca topar. */
export const COUNTER_RAISE = 1.1;
/** Royalties de quem não tem fornecedora (%). */
const NO_KIT_ROYALTY = 5;

/** Anos de amortização de compras e comissões no custo de elenco (fair play UEFA). */
export const AMORTIZATION_YEARS = 3;
/** Meses de livro-caixa (uma temporada) antes de julgar o fair play por razão (UEFA, Inglaterra). */
export const FFP_MIN_MONTHS = 12;

export interface FinanceHost {
  readonly world: WorldState;
  readonly rng: Rng;
  readonly data: GameData;
  readonly treasury: Treasury;
  squadOf(clubId: string): readonly Player[];
  playerWageBill(clubId: string): Cents;
  staffWageBill(clubId: string): Cents;
  /** Posição atual ou, antes da estreia, a esperada pela reputação. */
  positionOf(clubId: string): number;
  teamsIn(clubId: string): number;
  hasNextFixture(clubId: string): boolean;
  /** Divisão da liga do clube (1 = elite): escala TV e premiação. */
  tierOf(clubId: string): number;
  hasPlayed(clubId: string): boolean;
  /** Fase recente de −1 (só derrotas) a 1 (só vitórias). */
  form(clubId: string): number;
  starsOf(p: Player): number;
  react(key: RelationKey, delta: number, reason: string, params?: MessageParams): void;
  post(from: MessageSender, key: string, params: MessageParams, opts?: { important?: boolean; link?: { kind: 'screen'; id: string } }): DomainEvent;
  /** Conforto do estádio (Fase 6): multiplica a procura por ingressos. */
  crowdFactor(clubId: string): number;
  /** Conselho deliberativo (Fase 6): empréstimos precisam de aprovação. */
  approve(kind: 'loan', amount: Cents, ref: string | null): boolean;
}

/**
 * Finanças (GDD 6): salários toda segunda, receitas e custos no dia 1,
 * bilheteria em cada jogo em casa, premiação no fim da liga. Também os
 * comandos do diretor: preços, orçamento, empréstimos, antecipações e
 * patrocínios.
 */
export class FinanceService {
  constructor(private readonly host: FinanceHost) {}

  private get world(): WorldState {
    return this.host.world;
  }
  private get today(): GameDate {
    return this.world.date;
  }
  private get careerId(): string | null {
    return this.world.career.clubId;
  }
  private get t(): Treasury {
    return this.host.treasury;
  }
  rules(club: Club): FinanceRules {
    return rulesFor(this.host.data, club);
  }
  state(clubId: string): ClubFinance | undefined {
    return this.world.finance.clubs[clubId];
  }
  private club(id: string | null): Club | undefined {
    return id ? this.world.clubs[id] : undefined;
  }
  private nextId(prefix: string): string {
    this.world.finance.seq += 1;
    return `${prefix}${this.world.finance.seq}`;
  }
  positionOf(clubId: string): number {
    return this.host.positionOf(clubId);
  }
  private fanMood(clubId: string): number {
    return clubId === this.careerId ? this.world.career.relations.fans : AI_FAN_MOOD;
  }
  private financeAttr(): number {
    return this.world.career.director.finance;
  }

  // ------------------------------------------------------------ indicadores

  /** Salários semanais de tudo: elenco, comissão e técnico. */
  weeklyWages(clubId: string, staffBills?: ReadonlyMap<string, number>): { players: Cents; staff: Cents } {
    const club = this.club(clubId);
    const coach = club?.coachId ? this.world.coaches[club.coachId] : undefined;
    const staff = staffBills ? cents(staffBills.get(clubId) ?? 0) : this.host.staffWageBill(clubId);
    return { players: this.host.playerWageBill(clubId), staff: add(staff, coach?.contract?.wageWeekly ?? ZERO) };
  }

  /** Folha da comissão de todos os clubes numa passada só (dia de pagamento). */
  private staffBills(): Map<string, number> {
    const out = new Map<string, number>();
    for (const s of Object.values(this.world.staff)) if (s.clubId && s.contract) out.set(s.clubId, (out.get(s.clubId) ?? 0) + s.contract.wageWeekly);
    return out;
  }

  activeSponsors(clubId: string, on: GameDate = this.today) {
    return (this.state(clubId)?.sponsors ?? []).filter((s) => s.startDate <= on && s.endDate >= on);
  }

  royaltyPct(clubId: string, on: GameDate = this.today): number {
    return this.activeSponsors(clubId, on).find((s) => s.slot === 'kit')?.royaltyPct ?? NO_KIT_ROYALTY;
  }

  private topStars(clubId: string): number {
    const stars = this.host
      .squadOf(clubId)
      .map((p) => this.host.starsOf(p))
      .sort((a, b) => b - a)
      .slice(0, 3);
    return stars.length ? stars.reduce((a, b) => a + b, 0) / stars.length : 2;
  }

  monthlyTv(clubId: string): Cents {
    const club = this.club(clubId);
    if (!club) return ZERO;
    return cents(Math.round(tvAnnual(this.rules(club), this.host.positionOf(clubId), this.host.teamsIn(clubId), this.host.tierOf(clubId)) / 12));
  }

  monthlyShirts(clubId: string): number {
    const club = this.club(clubId);
    const f = this.state(clubId);
    if (!club || !f) return 0;
    return monthlyShirts(this.rules(club), club.fanBaseThousands, f.prices.shirt, starFactor(this.topStars(clubId)));
  }

  /** Ocupação esperada num jogo em casa contra um adversário médio (para projeções). */
  expectedGate(clubId: string): { attendance: number; gate: Cents } {
    const club = this.club(clubId);
    const f = this.state(clubId);
    if (!club || !f) return { attendance: 0, gate: ZERO };
    const rules = this.rules(club);
    const fill = crowdDemand({
      homeReputation: club.reputation,
      awayReputation: 65,
      fanMood: this.fanMood(clubId),
      form: this.host.form(clubId),
      rivalry: false,
      priceFactor: priceFactor(f.prices.ticket, referenceTicket(rules, club.reputation), rules.ticket.elasticity),
    });
    const attendance = Math.round(club.stadium.capacity * fill);
    return { attendance, gate: cents(attendance * f.prices.ticket) };
  }

  /**
   * Receita recorrente esperada para 12 meses (sem vendas de jogadores e sem
   * empréstimos): base do limite do banco, do cheque especial e da relação
   * folha ÷ receita.
   */
  recurringRevenue(clubId: string): Cents {
    const club = this.club(clubId);
    const f = this.state(clubId);
    if (!club || !f) return ZERO;
    const rules = this.rules(club);
    const teams = this.host.teamsIn(clubId);
    const position = this.host.positionOf(clubId);
    const sponsors = this.activeSponsors(clubId).reduce((a, s) => a + s.annualValue, 0);
    const homeGames = Math.max(1, teams - 1);
    const total =
      tvAnnual(rules, position, teams, this.host.tierOf(clubId)) +
      prizeFor(rules, position, this.host.tierOf(clubId)) +
      sponsors +
      f.members * f.prices.membership * 12 +
      merchIncome(this.monthlyShirts(clubId) * 12, f.prices.shirt, this.royaltyPct(clubId)) +
      this.expectedGate(clubId).gate * homeGames;
    return cents(Math.round(total));
  }

  overdraft(clubId: string): Cents {
    const club = this.club(clubId);
    return club ? overdraftLimit(this.rules(club), this.recurringRevenue(clubId)) : ZERO;
  }

  /** Pode pagar `amount` sem passar do cheque especial? */
  canPay(clubId: string, amount: Cents): boolean {
    const club = this.club(clubId);
    return club !== undefined && club.finances.balance - amount >= -this.overdraft(clubId);
  }

  /** Pode inscrever jogadores novos? (sem transfer ban) */
  canRegister(clubId: string): boolean {
    return !this.state(clubId)?.transferBan;
  }

  bankDebt(clubId: string): Cents {
    return cents(this.world.finance.loans.filter((l) => l.clubId === clubId && l.kind === 'bank').reduce((a, l) => a + l.outstanding, 0));
  }

  totalDebt(clubId: string): Cents {
    return cents(this.world.finance.loans.filter((l) => l.clubId === clubId).reduce((a, l) => a + l.outstanding, 0));
  }

  loanTerms(clubId: string): { maxAmount: Cents; annualRateBp: number } {
    const club = this.club(clubId);
    if (!club) return { maxAmount: ZERO, annualRateBp: 0 };
    const rules = this.rules(club);
    const revenue = this.recurringRevenue(clubId);
    const debtRatio = revenue > 0 ? this.totalDebt(clubId) / revenue : 1.5;
    return { maxAmount: loanLimit(rules, revenue, this.bankDebt(clubId)), annualRateBp: loanRateBp(rules, debtRatio, this.financeAttr()) };
  }

  /** Quanto a antecipação renderia agora (líquido do desconto). */
  advanceQuote(clubId: string, source: 'tv' | 'sponsor'): { months: number; gross: Cents; net: Cents; discountBp: number } | null {
    const club = this.club(clubId);
    if (!club) return null;
    if (this.world.finance.advances.some((a) => a.clubId === clubId && a.source === source && a.season === this.world.season)) return null;
    const { year, month } = toYmd(this.today);
    const months = 12 - month;
    if (months <= 0) return null;
    const perMonth = source === 'tv' ? this.monthlyTv(clubId) : cents(Math.round(this.activeSponsors(clubId, gameDate(year, 12, 31)).reduce((a, s) => a + s.annualValue, 0) / 12));
    const gross = cents(perMonth * months);
    if (gross <= 0) return null;
    const discountBp = advanceDiscountBp(this.rules(club), this.financeAttr());
    return { months, gross, net: cents(Math.round((gross * (10_000 - discountBp)) / 10_000)), discountBp };
  }

  private advanced(clubId: string, source: 'tv' | 'sponsor'): boolean {
    return this.world.finance.advances.some((a) => a.clubId === clubId && a.source === source && a.until >= this.today);
  }

  /** Métricas do fair play nos últimos 12 meses do livro-caixa. */
  ffpMetrics(clubId: string): FfpMetrics {
    const f = this.state(clubId);
    const months = (f?.ledger ?? []).slice(-12);
    let revenue = 0;
    let squadCost = 0;
    let result = 0;
    for (const m of months) {
      for (const [k, v] of Object.entries(m.income)) if (k !== 'financing') revenue += v;
      for (const [k, v] of Object.entries(m.expense)) {
        // Compras e comissões entram amortizadas (contrato médio de três anos), como na UEFA.
        if (k === 'wages') squadCost += v;
        else if (k === 'transfers' || k === 'agentFees') squadCost += v / AMORTIZATION_YEARS;
        if (k !== 'debtPrincipal') result -= v;
      }
    }
    result += revenue;
    const oldestOverdue = f?.overdue.reduce((a, o) => Math.max(a, diffDays(this.today, o.since)), 0) ?? 0;
    return {
      arrearsDays: f?.arrearsSince != null ? diffDays(this.today, f.arrearsSince) : 0,
      overdueDays: oldestOverdue,
      squadCost: cents(Math.round(squadCost)),
      revenue: cents(revenue),
      losses3y: cents(Math.max(0, -result)),
    };
  }

  // ------------------------------------------------------------------ o dia

  onDay(): DomainEvent[] {
    const events: DomainEvent[] = [];
    this.retryOverdue();
    if (weekday(this.today) === 1) {
      const bills = this.staffBills();
      for (const id of Object.keys(this.world.clubs)) events.push(...this.payWages(id, bills));
    }
    if (toYmd(this.today).day === 1) {
      for (const id of Object.keys(this.world.clubs)) events.push(...this.monthly(id));
      this.world.finance.advances = this.world.finance.advances.filter((a) => a.until >= this.today);
    }
    for (const id of Object.keys(this.world.clubs)) events.push(...this.seasonEnd(id));
    this.world.finance.offers = this.world.finance.offers.filter((o) => o.expiresOn >= this.today);
    return events;
  }

  private payWages(clubId: string, staffBills?: ReadonlyMap<string, number>): DomainEvent[] {
    const f = this.state(clubId);
    const club = this.club(clubId);
    if (!f || !club) return [];
    const { players, staff } = this.weeklyWages(clubId, staffBills);
    const due = players + staff;
    const room = Math.max(0, club.finances.balance + this.overdraft(clubId));
    const events: DomainEvent[] = [];
    if (room >= due) {
      this.t.debit(clubId, 'wages', players);
      this.t.debit(clubId, 'staffWages', staff);
      if (f.arrears > 0) this.payArrears(clubId, cents(Math.min(f.arrears, room - due)));
      return events;
    }
    // Sem dinheiro: paga o que dá e o resto vira salário atrasado.
    const share = due > 0 ? room / due : 0;
    const paidPlayers = cents(Math.floor(players * share));
    const paidStaff = cents(Math.floor(staff * share));
    this.t.debit(clubId, 'wages', paidPlayers);
    this.t.debit(clubId, 'staffWages', paidStaff);
    const unpaid = cents(due - paidPlayers - paidStaff);
    const first = f.arrears === 0;
    f.arrears = add(f.arrears, unpaid);
    f.arrearsSince ??= this.today;
    for (const p of this.host.squadOf(clubId)) p.morale = Math.max(0, p.morale - 4);
    if (clubId === this.careerId) {
      this.host.react('dressingRoom', -4, 'wagesLate', { amount: { money: f.arrears } });
      this.host.react('board', -2, 'wagesLate', { amount: { money: f.arrears } });
      if (first) events.push(this.host.post('board', 'wagesLate', { amount: { money: f.arrears } }, { important: true, link: { kind: 'screen', id: 'finances' } }));
    }
    return events;
  }

  private payArrears(clubId: string, amount: Cents): void {
    const f = this.state(clubId);
    if (!f || amount <= 0) return;
    const paid = cents(Math.min(amount, f.arrears));
    this.t.debit(clubId, 'wages', paid);
    f.arrears = sub(f.arrears, paid);
    if (f.arrears <= 0) {
      f.arrears = ZERO;
      f.arrearsSince = null;
      f.garnishPct = 0;
    }
  }

  /** Receita sujeita a penhora: a parte retida paga os salários atrasados. */
  private garnished(clubId: string, amount: Cents): void {
    const f = this.state(clubId);
    if (!f || f.garnishPct <= 0 || f.arrears <= 0) return;
    this.payArrears(clubId, cents(Math.floor((amount * f.garnishPct) / 100)));
  }

  private monthly(clubId: string): DomainEvent[] {
    const club = this.club(clubId);
    const f = this.state(clubId);
    if (!club || !f) return [];
    const rules = this.rules(club);
    const events: DomainEvent[] = [];

    // Receitas do mês.
    if (!this.advanced(clubId, 'tv')) {
      const tv = this.monthlyTv(clubId);
      this.t.credit(clubId, 'tv', tv);
      this.garnished(clubId, tv);
    }
    if (!this.advanced(clubId, 'sponsor')) {
      const sponsors = this.activeSponsors(clubId).reduce((a, s) => a + s.annualValue, 0);
      this.t.credit(clubId, 'sponsorship', cents(Math.round(sponsors / 12)));
    }
    f.members = nextMembers(f.members, targetMembers(rules, club.fanBaseThousands, f.prices.membership, this.fanMood(clubId)), rules.membership.drift);
    this.t.credit(clubId, 'membership', cents(f.members * f.prices.membership));
    this.t.credit(clubId, 'merchandising', merchIncome(this.monthlyShirts(clubId), f.prices.shirt, this.royaltyPct(clubId)));

    // Custos do mês.
    this.t.debit(clubId, 'operations', cents(Math.round(operationsAnnual(rules, club.stadium.capacity, club.reputation, this.host.tierOf(clubId)) / 12)));
    for (const loan of this.world.finance.loans.filter((l) => l.clubId === clubId)) this.payLoan(loan);
    this.world.finance.loans = this.world.finance.loans.filter((l) => l.outstanding > 0);
    if (club.finances.balance < 0) this.t.debit(clubId, 'interest', cents(Math.round((-club.finances.balance * rules.debt.overdraftMonthlyBp) / 10_000)));
    syncDebt(this.world, clubId);

    // Penhora, transfer ban e fair play.
    events.push(...this.checks(clubId));

    // Patrocínios: a IA renova sozinha; o diretor recebe propostas.
    if (clubId === this.careerId) events.push(...this.sponsorOffers(clubId));
    else this.aiRenewSponsors(club);
    return events;
  }

  private payLoan(loan: Loan): void {
    const interest = monthlyInterest(loan.outstanding, loan.annualRateBp);
    const principal = cents(Math.max(0, Math.min(loan.outstanding, loan.monthlyPayment - interest)));
    this.t.debit(loan.clubId, 'interest', interest);
    this.t.debit(loan.clubId, 'debtPrincipal', principal);
    loan.outstanding = sub(loan.outstanding, principal);
    if (loan.endDate <= this.today && loan.outstanding > 0) {
      // Última parcela: quita o resto.
      this.t.debit(loan.clubId, 'debtPrincipal', loan.outstanding);
      loan.outstanding = ZERO;
    }
  }

  private checks(clubId: string): DomainEvent[] {
    const club = this.club(clubId);
    const f = this.state(clubId);
    if (!club || !f) return [];
    const rules = this.rules(club);
    const career = clubId === this.careerId;
    const events: DomainEvent[] = [];

    if (f.arrearsSince !== null && f.garnishPct === 0 && diffDays(this.today, f.arrearsSince) >= rules.arrears.garnishAfterDays) {
      f.garnishPct = rules.arrears.garnishPct;
      if (career) events.push(this.host.post('board', 'garnishment', { pct: f.garnishPct }, { important: true, link: { kind: 'screen', id: 'finances' } }));
    }

    const ffpRules = this.host.data.ffpRules.find((r) => r.regime === rules.ffpRegime);
    const before = f.ffp.status;
    // Regras por razão de custos (UEFA, Inglaterra) são julgadas no fim da temporada
    // da liga, com um ano inteiro de livro-caixa; as do Brasil, todo mês.
    const settled =
      rules.ffpRegime === 'bra' || (f.ledger.length >= FFP_MIN_MONTHS && this.host.hasPlayed(clubId) && !this.host.hasNextFixture(clubId));
    const status = ffpRules && settled ? ffpStatus(ffpRules, this.ffpMetrics(clubId)) : 'ok';
    f.ffp = { status, checkedOn: this.today };
    if (career && status === 'warning' && before === 'ok') {
      events.push(this.host.post('board', 'ffpWarning', {}, { important: true, link: { kind: 'screen', id: 'finances' } }));
    }

    const overdueBan = f.overdue.some((o) => diffDays(this.today, o.since) > (ffpRules?.regime === 'bra' ? ffpRules.overdueGraceDays : 30));
    const shouldBan = overdueBan || status === 'breach';
    if (shouldBan && !f.transferBan) {
      f.transferBan = { since: this.today, reason: overdueBan ? 'overdue' : 'ffp' };
      if (career) {
        this.host.react('president', -5, 'transferBan');
        this.host.react('board', -4, 'transferBan');
        events.push(this.host.post('board', 'transferBan', { reason: { key: `finance.ban.${f.transferBan.reason}` } }, { important: true, link: { kind: 'screen', id: 'finances' } }));
      }
    } else if (!shouldBan && f.transferBan) {
      f.transferBan = null;
      if (career) events.push(this.host.post('board', 'banLifted', {}, { important: true, link: { kind: 'screen', id: 'finances' } }));
    }

    if (career) {
      if (club.finances.balance < 0) this.host.react('board', -2, 'negativeBalance', { amount: { money: club.finances.balance } });
    }
    return events;
  }

  // ---------------------------------------------------------- parcelas (6.4)

  /** Parcela de transferência que vence hoje: paga se houver caixa; senão fica atrasada. */
  payInstallment(i: Installment): void {
    if (this.canPay(i.fromClubId, i.amount)) {
      this.t.move(i.fromClubId, i.toClubId, i.amount);
      return;
    }
    this.state(i.fromClubId)?.overdue.push({ ...i, since: this.today });
  }

  private retryOverdue(): void {
    for (const f of Object.values(this.world.finance.clubs)) {
      if (!f.overdue.length) continue;
      f.overdue = f.overdue.filter((o) => {
        if (!this.canPay(o.fromClubId, o.amount)) return true;
        this.t.move(o.fromClubId, o.toClubId, o.amount);
        return false;
      });
    }
  }

  // ----------------------------------------------------------- dia de jogo

  /** Procura e preço do jogo, antes da partida (o acaso entra na simulação). */
  crowdFor(fixture: Fixture): { demand: number; ticketCents: Cents } | undefined {
    const home = this.club(fixture.homeId);
    const away = this.club(fixture.awayId);
    const f = this.state(fixture.homeId);
    if (!home || !away || !f) return undefined;
    const rules = this.rules(home);
    return {
      demand:
        crowdDemand({
          homeReputation: home.reputation,
          awayReputation: away.reputation,
          fanMood: this.fanMood(home.id),
          form: this.host.form(home.id),
          rivalry: home.rivals.includes(away.id),
          priceFactor: priceFactor(f.prices.ticket, referenceTicket(rules, home.reputation), rules.ticket.elasticity),
        }) * this.host.crowdFactor(home.id),
      ticketCents: f.prices.ticket,
    };
  }

  /** Bilheteria para o mandante (com penhora, se houver) e viagem para o visitante. */
  afterMatch(fixture: Fixture, report: MatchReport): void {
    const f = this.state(fixture.homeId);
    if (f) {
      if (f.attendance.season !== this.world.season) f.attendance = { season: this.world.season, matches: 0, total: 0 };
      f.attendance.matches += 1;
      f.attendance.total += report.attendance;
      this.t.credit(fixture.homeId, 'gate', report.gate);
      this.garnished(fixture.homeId, report.gate);
    }
    const away = this.club(fixture.awayId);
    if (away) this.t.debit(away.id, 'travel', cents(Math.round(this.rules(away).operations.travelPerAwayCents * Math.sqrt(tierScale(this.rules(away), this.host.tierOf(away.id))))));
  }

  /** Prêmio por passar de fase numa copa. */
  cupPrize(clubId: string, amount: Cents): void {
    this.t.credit(clubId, 'prize', amount);
    this.garnished(clubId, amount);
  }

  tierOf(clubId: string): number {
    return this.host.tierOf(clubId);
  }

  private seasonEnd(clubId: string): DomainEvent[] {
    const f = this.state(clubId);
    const club = this.club(clubId);
    if (!f || !club || f.prizeSeason === this.world.season) return [];
    if (!this.host.hasPlayed(clubId) || this.host.hasNextFixture(clubId)) return [];
    f.prizeSeason = this.world.season;
    const position = this.host.positionOf(clubId);
    const prize = prizeFor(this.rules(club), position, this.host.tierOf(clubId));
    this.t.credit(clubId, 'prize', prize);
    let bonus = 0;
    for (const s of f.sponsors) {
      if (s.bonus && s.endDate >= this.today && s.startDate <= this.today && position <= s.bonus.position) bonus += s.bonus.amount;
    }
    if (bonus > 0) this.t.credit(clubId, 'sponsorship', cents(bonus));
    if (clubId !== this.careerId) return [];
    return [this.host.post('board', 'prizeMoney', { position, amount: { money: prize }, bonus: { money: cents(bonus) } }, { link: { kind: 'screen', id: 'finances' } })];
  }

  // ------------------------------------------------------------ patrocínio

  private aiRenewSponsors(club: Club): void {
    const f = this.state(club.id);
    if (!f) return;
    const rng = Rng.fromSeed(`${this.world.seed}:sp:${club.id}:${this.today}`);
    const taken = new Set(f.sponsors.map((s) => s.brand));
    f.sponsors = f.sponsors.filter((s) => s.endDate >= this.today);
    for (const slot of ['master', 'kit'] as const) {
      if (f.sponsors.some((s) => s.slot === slot)) continue;
      const c = makeContract(this.rules(club), rng, club, slot, this.today, rng.int(1, 3), taken);
      taken.add(c.brand);
      f.sponsors.push(c);
    }
  }

  /** Espaços sem contrato ou terminando em até 90 dias recebem propostas. */
  private sponsorOffers(clubId: string): DomainEvent[] {
    const club = this.club(clubId);
    const f = this.state(clubId);
    if (!club || !f) return [];
    f.sponsors = f.sponsors.filter((s) => s.endDate >= this.today);
    const rng = Rng.fromSeed(`${this.world.seed}:offers:${this.today}`);
    const rules = this.rules(club);
    const taken = new Set([...f.sponsors.map((s) => s.brand), ...this.world.finance.offers.map((o) => o.brand)]);
    let count = 0;
    const position = this.host.positionOf(clubId);
    const teams = this.host.teamsIn(clubId);
    const performance = 1.1 - (position - 1) / Math.max(1, teams - 1) * 0.25;
    for (const slot of SPONSOR_SLOTS) {
      const current = f.sponsors.filter((s) => s.slot === slot).sort((a, b) => b.endDate - a.endDate)[0];
      if (current && diffDays(current.endDate, this.today) > RENEWAL_WINDOW) continue;
      if (this.world.finance.offers.some((o) => o.slot === slot)) continue;
      const start = current ? addDays(current.endDate, 1) : this.today;
      for (let i = 0; i < OFFERS_PER_SLOT; i++) {
        const years = rng.int(1, 3);
        const value = roundTo(sponsorValue(rules, slot, club.reputation) * performance * rng.range(0.85, 1.12), 1_000_000);
        if (value <= 0) continue;
        const brand = pickBrand(rng, slot, taken);
        taken.add(brand);
        const goal = this.world.career.goal;
        const offer: SponsorOffer = {
          id: this.nextId('sp'),
          slot,
          brand,
          annualValue: value,
          startDate: start,
          endDate: gameDate(toYmd(start).year + years - 1, 12, 31),
          years,
          bonus: rng.chance(0.5) && goal ? { position: goal.position, amount: roundTo(value * 0.15, 100_000) } : null,
          royaltyPct: slot === 'kit' ? rng.int(rules.sponsorship.royaltyPctMin, rules.sponsorship.royaltyPctMax) : 0,
          expiresOn: addDays(this.today, OFFER_DAYS),
          countered: false,
        };
        this.world.finance.offers.push(offer);
        count++;
      }
    }
    if (!count) return [];
    return [this.host.post('market', 'sponsorOffers', { count }, { link: { kind: 'screen', id: 'sponsors' } })];
  }

  /** Ao assumir um clube: zera propostas antigas e abre as primeiras. */
  onTakeJob(clubId: string): DomainEvent[] {
    this.world.finance.offers = [];
    return this.sponsorOffers(clubId);
  }

  private offer(id: string): SponsorOffer | undefined {
    return this.world.finance.offers.find((o) => o.id === id);
  }

  acceptSponsor({ offerId }: CommandMap['acceptSponsor']): FinanceResult {
    const clubId = this.careerId;
    const f = clubId ? this.state(clubId) : undefined;
    const o = this.offer(offerId);
    if (!clubId || !f) return fail('noCareer');
    if (!o) return fail('unknownOffer');
    const { id: _id, years: _years, expiresOn: _exp, countered: _c, ...contract } = o;
    f.sponsors.push(contract);
    this.world.finance.offers = this.world.finance.offers.filter((x) => x.slot !== o.slot);
    return done([{ type: 'sponsorSigned', slot: o.slot }]);
  }

  counterSponsor({ offerId }: CommandMap['counterSponsor']): FinanceResult {
    const o = this.offer(offerId);
    if (!this.careerId) return fail('noCareer');
    if (!o) return fail('unknownOffer');
    if (o.countered) return fail('alreadyCountered');
    const d = this.world.career.director;
    const chance = Math.min(0.85, Math.max(0.1, 0.4 + (d.negotiation - 10) * 0.03 + (this.world.career.relations.fans - 50) / 500));
    if (this.host.rng.chance(chance)) {
      o.annualValue = roundTo(o.annualValue * COUNTER_RAISE, 100_000);
      if (o.bonus) o.bonus = { ...o.bonus, amount: roundTo(o.bonus.amount * COUNTER_RAISE, 100_000) };
      o.countered = true;
      return done([{ type: 'sponsorCountered', offerId, accepted: true }]);
    }
    this.world.finance.offers = this.world.finance.offers.filter((x) => x.id !== offerId);
    return done([{ type: 'sponsorCountered', offerId, accepted: false }]);
  }

  rejectSponsor({ offerId }: CommandMap['rejectSponsor']): FinanceResult {
    if (!this.offer(offerId)) return fail('unknownOffer');
    this.world.finance.offers = this.world.finance.offers.filter((x) => x.id !== offerId);
    return done();
  }

  // --------------------------------------------------------------- comandos

  setPrices({ ticket, membership, shirt }: CommandMap['setPrices']): FinanceResult {
    const clubId = this.careerId;
    const club = this.club(clubId);
    const f = clubId ? this.state(clubId) : undefined;
    if (!clubId || !club || !f) return fail('noCareer');
    const rules = this.rules(club);
    const within = (v: Cents | undefined, lo: number, hi: number) => v === undefined || (Number.isSafeInteger(v) && v >= lo && v <= hi);
    if (!within(ticket, rules.ticket.minCents, rules.ticket.maxCents)) return fail('invalidPrice');
    if (!within(membership, rules.membership.minCents, rules.membership.maxCents)) return fail('invalidPrice');
    if (!within(shirt, rules.merch.minCents, rules.merch.maxCents)) return fail('invalidPrice');
    // Torcida sente aumento e redução de ingresso e mensalidade.
    let felt = 0;
    for (const [next, prev] of [
      [ticket, f.prices.ticket],
      [membership, f.prices.membership],
    ] as const) {
      if (next === undefined || prev <= 0) continue;
      const change = (next - prev) / prev;
      if (change > PRICE_NOTICE) felt -= 3;
      else if (change < -PRICE_NOTICE) felt += 2;
    }
    if (felt !== 0) this.host.react('fans', felt, felt < 0 ? 'priceRise' : 'priceCut');
    f.prices = { ticket: ticket ?? f.prices.ticket, membership: membership ?? f.prices.membership, shirt: shirt ?? f.prices.shirt };
    return done();
  }

  reallocateBudget({ direction, amount }: CommandMap['reallocateBudget']): FinanceResult {
    const club = this.club(this.careerId);
    if (!club) return fail('noCareer');
    if (!Number.isSafeInteger(amount) || amount <= 0) return fail('invalidAmount');
    const weeks = this.rules(club).budget.reallocationWeeks;
    if (direction === 'toWage') {
      if (amount > club.finances.transferBudget) return fail('transferBudgetExceeded');
      const weekly = transferToWage(amount, weeks);
      if (weekly <= 0) return fail('invalidAmount');
      club.finances.transferBudget = sub(club.finances.transferBudget, wageToTransfer(weekly, weeks));
      club.finances.wageBudgetWeekly = add(club.finances.wageBudgetWeekly, weekly);
    } else {
      if (club.finances.wageBudgetWeekly - amount < this.host.playerWageBill(club.id)) return fail('wageBudgetExceeded');
      club.finances.wageBudgetWeekly = sub(club.finances.wageBudgetWeekly, amount);
      club.finances.transferBudget = add(club.finances.transferBudget, wageToTransfer(amount, weeks));
    }
    return done();
  }

  takeLoan({ amount, months }: CommandMap['takeLoan']): FinanceResult {
    const clubId = this.careerId;
    if (!clubId) return fail('noCareer');
    if (!(LOAN_MONTHS as readonly number[]).includes(months)) return fail('invalidAmount');
    if (!Number.isSafeInteger(amount) || amount < MIN_LOAN_CENTS) return fail('invalidAmount');
    const terms = this.loanTerms(clubId);
    if (amount > terms.maxAmount) return fail('loanRefused');
    if (!this.host.approve('loan', amount, null)) return fail('boardRejected');
    const loan: Loan = {
      id: this.nextId('ln'),
      clubId,
      kind: 'bank',
      principal: amount,
      outstanding: amount,
      annualRateBp: terms.annualRateBp,
      monthlyPayment: amortizedPayment(amount, terms.annualRateBp, months),
      startDate: this.today,
      endDate: addDays(this.today, Math.round(months * 30.4)),
    };
    this.world.finance.loans.push(loan);
    this.t.credit(clubId, 'financing', amount);
    syncDebt(this.world, clubId);
    this.host.react('board', -1, 'newLoan', { amount: { money: amount } });
    return done([{ type: 'loanTaken', loanId: loan.id }]);
  }

  /** Quitação antecipada de um empréstimo com dinheiro em caixa (sem cheque especial). */
  repayLoan({ loanId }: CommandMap['repayLoan']): FinanceResult {
    const clubId = this.careerId;
    const club = this.club(clubId);
    const loan = this.world.finance.loans.find((l) => l.id === loanId);
    if (!clubId || !club) return fail('noCareer');
    if (!loan || loan.clubId !== clubId) return fail('unknownLoan');
    if (club.finances.balance < loan.outstanding) return fail('notEnoughCash');
    this.t.debit(clubId, 'debtPrincipal', loan.outstanding);
    this.world.finance.loans = this.world.finance.loans.filter((l) => l.id !== loanId);
    syncDebt(this.world, clubId);
    this.host.react('board', 2, 'debtRepaid', { amount: { money: loan.outstanding } });
    return done();
  }

  advanceRevenue({ source }: CommandMap['advanceRevenue']): FinanceResult {
    const clubId = this.careerId;
    if (!clubId) return fail('noCareer');
    const quote = this.advanceQuote(clubId, source);
    if (!quote) return fail('advanceUnavailable');
    this.world.finance.advances.push({ clubId, source, until: gameDate(toYmd(this.today).year, 12, 31), season: this.world.season });
    this.t.credit(clubId, source === 'tv' ? 'tv' : 'sponsorship', quote.gross);
    this.t.debit(clubId, 'interest', sub(quote.gross, quote.net));
    return done();
  }

  /** Pendências financeiras para a barra lateral. */
  pending(clubId: string): { finances: number; sponsors: number } {
    const f = this.state(clubId);
    const alerts = f ? (f.arrears > 0 ? 1 : 0) + (f.transferBan ? 1 : 0) + (f.overdue.length ? 1 : 0) : 0;
    return { finances: alerts, sponsors: this.world.finance.offers.length };
  }

}
