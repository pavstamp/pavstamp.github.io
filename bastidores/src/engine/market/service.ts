import { addDays, gameDate, toYmd, weekday, type GameDate } from '../core/gameDate';
import { add, cents, scale, splitInstallments, ZERO, type Cents } from '../core/money';
import type { Rng } from '../core/rng';
import type { CalendarTemplate } from '../data/schemas';
import type { CommandMap, DomainEvent, EngineErrorCode } from '../commands/types';
import { SQUAD_TEMPLATE } from '../people/generate';
import { ageOn } from '../people/ability';
import type { Bid, Club, Contract, Installment, MatchReport, Negotiation, Offer, Player, Terms, TransferRecord, WorldState } from '../state/world';
import { MAX_SQUAD, MIN_SQUAD, PRECONTRACT_DAYS, RENEWAL_COOLDOWN_DAYS, contractEndFor, daysLeft, installmentDates, releaseCost } from './contracts';
import {
  REFUSE_INTEREST,
  importanceFactor,
  playerStance,
  respondToBid,
  respondToTerms,
  roundFee,
  sellerStance,
  yearsRange,
} from './negotiation';
import { FULL_KNOWLEDGE, MATCH_KNOWLEDGE, MATCH_KNOWLEDGE_CAP, MAX_MISSIONS, MISSION_COST_CENTS } from './scouting';
import { expectedWeeklyWage, marketValue } from './valuation';
import { windowStatus, type WindowStatus } from './windows';
import type { Treasury } from '../finance/treasury';

/**
 * Mercado (GDD 5.1, 5.2, 5.6, 8.3, 8.5): negociações do seu clube, propostas
 * recebidas, IA dos outros clubes, contratos que vencem, empréstimos,
 * parcelas e olheiros. Opera direto sobre o estado do mundo do motor.
 */

/** Fração de uma venda que volta como verba de transferências. */
export const SALE_BUDGET_SHARE = 0.5;
/** Dias para responder a uma proposta recebida. */
export const OFFER_DAYS = 7;
/** Limites semanais da IA (contratações entre clubes da IA e propostas a você). */
export const AI_MOVES_PER_WEEK = 6;
export const AI_OFFERS_PER_WEEK = 2;
export const AI_ACTIVITY = 0.35;

export type MarketResult = { readonly ok: true; readonly events: DomainEvent[] } | { readonly ok: false; readonly code: EngineErrorCode };

export interface MarketHost {
  readonly world: WorldState;
  readonly rng: Rng;
  readonly calendar: CalendarTemplate | undefined;
  squadOf(clubId: string): readonly Player[];
  /** Jogadores do clube emprestados a outros (índice do motor). */
  loanedOutOf(clubId: string): readonly Player[];
  reindex(): void;
  /** Agentes e funcionários (Fase 3): interesse, comissão e scouting. */
  readonly people: {
    agentInterest(p: Player): number;
    agentCommission(p: Player, fee: Cents, wageWeekly: Cents | null): Cents;
    missionDays(): number;
    matchKnowledge(): number;
  };
  /** Finanças (Fase 4): todo pagamento passa pela tesouraria. */
  readonly treasury: Treasury;
  payInstallment(i: Installment): void;
  /** Clube sem transfer ban pode inscrever jogadores novos. */
  canRegister(clubId: string): boolean;
  /** Conselho deliberativo (Fase 6): transferências grandes precisam de aprovação. */
  approve(kind: 'transfer', amount: Cents, ref: string): boolean;
}

/** Dias antes do fim do contrato em que a IA decide renovar. */
const AI_RENEWAL_NOTICE_DAYS = 21;

const fail = (code: EngineErrorCode): MarketResult => ({ ok: false, code });
const done = (events: DomainEvent[]): MarketResult => ({ ok: true, events });
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export class MarketService {
  constructor(private readonly host: MarketHost) {}

  private get world(): WorldState {
    return this.host.world;
  }
  private get m() {
    return this.host.world.market;
  }
  private get today(): GameDate {
    return this.host.world.date;
  }
  private get careerId(): string | null {
    return this.host.world.career.clubId;
  }

  window(date: GameDate = this.today): WindowStatus {
    if (!this.host.calendar) return { open: false, closesOn: null, opensOn: null };
    return windowStatus(this.host.calendar, date);
  }

  // ------------------------------------------------------------ utilidades

  wageBill(clubId: string): Cents {
    let total = 0;
    for (const p of this.host.squadOf(clubId)) {
      if (!p.contract) continue;
      total += p.loan ? Math.round((p.contract.wageWeekly * p.loan.wageSharePct) / 100) : p.contract.wageWeekly;
    }
    for (const p of this.host.loanedOutOf(clubId)) {
      if (p.loan?.parentClubId === clubId && p.contract) total += Math.round((p.contract.wageWeekly * (100 - p.loan.wageSharePct)) / 100);
    }
    return cents(total);
  }

  /** Posição do jogador no elenco por habilidade (0 = melhor). */
  squadRank(p: Player): number {
    if (!p.clubId) return 99;
    return this.host.squadOf(p.clubId).filter((o) => o.ability > p.ability).length;
  }

  squadLevel(clubId: string): number {
    const top = this.host.squadOf(clubId).map((p) => p.ability).sort((a, b) => b - a).slice(0, 11);
    return top.length ? top.reduce((s, a) => s + a, 0) / top.length : 0;
  }

  /** Habilidade do 11º melhor jogador: régua para "este reforça o time?". */
  benchmark(clubId: string): number {
    const sorted = this.host.squadOf(clubId).map((p) => p.ability).sort((a, b) => b - a);
    return sorted[Math.min(10, sorted.length - 1)] ?? 0;
  }

  knowledgeOf(p: Player): number {
    const career = this.careerId;
    if (career && (p.clubId === career || p.loan?.parentClubId === career)) return FULL_KNOWLEDGE;
    return this.m.knowledge[p.id] ?? 0;
  }

  openNegotiationFor(playerId: string): Negotiation | undefined {
    return this.m.negotiations.find((n) => n.playerId === playerId && n.stage !== 'closed');
  }

  private nextId(prefix: string): string {
    this.m.seq += 1;
    return `${prefix}${this.m.seq}`;
  }

  private club(id: string | null): Club | undefined {
    return id ? this.world.clubs[id] : undefined;
  }

  private isPendingMove(playerId: string): boolean {
    return this.m.pendingMoves.some((m) => m.playerId === playerId);
  }

  // -------------------------------------------------------------- comandos

  setShortlist({ playerId, on }: CommandMap['setShortlist']): MarketResult {
    if (!this.world.players[playerId]) return fail('unknownPlayer');
    const has = this.m.shortlist.includes(playerId);
    if (on && !has) this.m.shortlist.push(playerId);
    if (!on && has) this.m.shortlist = this.m.shortlist.filter((id) => id !== playerId);
    return done([{ type: 'shortlistChanged', playerId, on }]);
  }

  setListing({ playerId, transfer, loan }: CommandMap['setListing']): MarketResult {
    const p = this.world.players[playerId];
    if (!p) return fail('unknownPlayer');
    if (!this.careerId || p.clubId !== this.careerId) return fail('notOwnPlayer');
    if (p.loan) return fail('onLoan');
    if (transfer || loan) this.m.listings[playerId] = { transfer, loan };
    else delete this.m.listings[playerId];
    return done([{ type: 'listingChanged', playerId }]);
  }

  /** Tipos de conversa possíveis hoje com este jogador. */
  canStart(p: Player): ('transfer' | 'loan' | 'precontract' | 'free' | 'renewal')[] {
    const career = this.careerId;
    if (!career || this.openNegotiationFor(p.id) || this.isPendingMove(p.id)) return [];
    if (p.clubId === career) return p.loan ? [] : ['renewal'];
    if (p.loan) return [];
    if (!p.clubId) return ['free'];
    const out: ('transfer' | 'loan' | 'precontract')[] = [];
    if (this.window().open) out.push('transfer', 'loan');
    if (daysLeft(p.contract, this.today) <= PRECONTRACT_DAYS) out.push('precontract');
    return out;
  }

  startNegotiation({ playerId, kind: requested }: CommandMap['startNegotiation']): MarketResult {
    const career = this.careerId;
    if (!career) return fail('noCareer');
    const buyer = this.world.clubs[career] as Club;
    const p = this.world.players[playerId];
    if (!p || p.retired) return fail('unknownPlayer');
    if (this.openNegotiationFor(playerId)) return fail('negotiationExists');
    if (this.isPendingMove(playerId)) return fail('negotiationExists');

    if (requested !== 'renewal' && !this.host.canRegister(career)) return fail('transferBan');
    let kind: Negotiation['kind'] = requested;
    if (requested === 'renewal') {
      if (p.clubId !== career) return fail('notOwnPlayer');
      if (p.loan) return fail('onLoan');
      const recent = this.m.negotiations.find(
        (n) => n.playerId === playerId && n.kind === 'renewal' && n.outcome !== 'signed' && this.today - n.updatedOn < RENEWAL_COOLDOWN_DAYS,
      );
      if (recent) return fail('tooSoon');
    } else {
      if (p.clubId === career) return fail('ownPlayer');
      if (p.loan) return fail('onLoan');
      if (!p.clubId) kind = 'free';
      else if (requested === 'precontract') {
        if (daysLeft(p.contract, this.today) > PRECONTRACT_DAYS) return fail('tooEarly');
      } else if (!this.window().open) return fail('windowClosed');
      if (kind !== 'precontract' && this.host.squadOf(career).length >= MAX_SQUAD) return fail('squadFull');
    }

    const seller = kind === 'transfer' || kind === 'loan' ? this.club(p.clubId) : undefined;
    const stance = seller
      ? sellerStance(
          { value: p.value, squadRank: this.squadRank(p), contractDaysLeft: daysLeft(p.contract, this.today), sellerBalance: seller.finances.balance },
          this.host.rng,
        )
      : { askFee: ZERO, minFee: ZERO, minWageSharePct: 0, patience: 100 };
    const current = this.club(p.clubId);
    const ps = playerStance(
      {
        ability: p.ability,
        age: ageOn(p.birthDate, this.today),
        ambition: p.personality.ambition,
        loyalty: p.personality.loyalty,
        morale: p.morale,
        buyerReputation: buyer.reputation,
        currentReputation: kind === 'renewal' ? null : (current?.reputation ?? null),
        currentWage: p.contract?.wageWeekly ?? null,
        kind,
      },
      this.host.rng,
    );
    const n: Negotiation = {
      id: this.nextId('n'),
      playerId,
      kind,
      sellerId: seller?.id ?? null,
      stage: seller ? 'club' : 'player',
      outcome: null,
      startedOn: this.today,
      updatedOn: this.today,
      clubRounds: 0,
      playerRounds: 0,
      sellerPatience: stance.patience,
      playerPatience: ps.patience,
      hidden: {
        askFee: stance.askFee,
        minFee: kind === 'loan' ? (this.squadRank(p) < 11 ? roundFee(p.value * 0.15) : ZERO) : stance.minFee,
        minWageSharePct: stance.minWageSharePct,
        askWage: ps.askWage,
        minWage: ps.minWage,
        minYears: ps.minYears,
        maxYears: ps.maxYears,
        interest: clamp(ps.interest + this.host.people.agentInterest(p), 0, 100),
      },
      bid: null,
      clubCounter: null,
      agreed: null,
      terms: null,
      playerCounter: null,
      log: [],
    };
    this.m.negotiations.push(n);
    if (n.stage === 'player' && n.hidden.interest < REFUSE_INTEREST) {
      this.close(n, 'refused', 'player', 'refuse');
      return done([{ type: 'negotiationUpdated', negotiationId: n.id, reaction: 'refused' }]);
    }
    return done([{ type: 'negotiationUpdated', negotiationId: n.id, reaction: 'opened' }]);
  }

  private find(id: string): Negotiation | MarketResult {
    const n = this.m.negotiations.find((x) => x.id === id);
    if (!n) return fail('unknownNegotiation');
    if (n.stage === 'closed') return fail('negotiationClosed');
    return n;
  }

  private log(n: Negotiation, actor: 'you' | 'club' | 'player', action: Negotiation['log'][number]['action'], fee: Cents | null = null, wage: Cents | null = null) {
    n.log.push({ date: this.today, actor, action, fee, wage });
    n.updatedOn = this.today;
  }

  private close(n: Negotiation, outcome: NonNullable<Negotiation['outcome']>, actor: 'you' | 'club' | 'player', action: Negotiation['log'][number]['action']) {
    n.stage = 'closed';
    n.outcome = outcome;
    n.clubCounter = null;
    n.playerCounter = null;
    this.log(n, actor, action);
  }

  private validBid(bid: Bid, kind: Negotiation['kind']): boolean {
    const ints = [bid.fee, bid.installments, bid.sellOnPct, bid.wageSharePct].every(Number.isSafeInteger);
    if (!ints || bid.fee < 0 || bid.installments < 1 || bid.installments > 4) return false;
    if (bid.sellOnPct < 0 || bid.sellOnPct > 50 || bid.wageSharePct < 0 || bid.wageSharePct > 100) return false;
    if (kind === 'loan') return bid.installments === 1 && bid.sellOnPct === 0;
    return true;
  }

  submitBid({ negotiationId, bid }: CommandMap['submitBid']): MarketResult {
    const n = this.find(negotiationId);
    if ('ok' in n) return n;
    if (n.stage !== 'club') return fail('wrongStage');
    if (!this.validBid(bid, n.kind)) return fail('invalidBid');
    const buyer = this.world.clubs[this.careerId ?? ''];
    if (!buyer) return fail('noCareer');
    if (bid.fee > buyer.finances.transferBudget) return fail('transferBudgetExceeded');
    if (!this.window().open) return fail('windowClosed');
    if (n.kind === 'transfer' && !this.host.approve('transfer', bid.fee, n.id)) return fail('boardRejected');
    const p = this.world.players[n.playerId] as Player;
    if (n.kind === 'loan' && p.contract) {
      const share = Math.round((p.contract.wageWeekly * bid.wageSharePct) / 100);
      if (this.wageBill(buyer.id) + share > buyer.finances.wageBudgetWeekly) return fail('wageBudgetExceeded');
    }
    const clean: Bid = n.kind === 'loan' ? { ...bid, installments: 1, sellOnPct: 0 } : { ...bid, wageSharePct: 100 };
    n.bid = clean;
    n.clubCounter = null;
    this.log(n, 'you', 'bid', clean.fee);
    const r = respondToBid(n, clean, p.contract?.releaseClause ?? null);
    n.sellerPatience = r.patience;
    n.clubRounds = r.rounds;
    if (r.reaction === 'brokenOff') {
      this.close(n, 'brokenOff', 'club', 'breakOff');
      return done([{ type: 'negotiationUpdated', negotiationId, reaction: 'brokenOff' }]);
    }
    if (r.reaction === 'countered') {
      n.clubCounter = r.counter;
      this.log(n, 'club', 'counter', r.counter?.fee ?? null);
      return done([{ type: 'negotiationUpdated', negotiationId, reaction: 'countered' }]);
    }
    this.log(n, 'club', 'accept', clean.fee);
    return this.agreeWithClub(n, clean);
  }

  /** Clube de acordo: passa à conversa com o jogador (ou fecha o empréstimo). */
  private agreeWithClub(n: Negotiation, bid: Bid): MarketResult {
    n.agreed = bid;
    n.clubCounter = null;
    if (n.hidden.interest < REFUSE_INTEREST) {
      this.close(n, 'refused', 'player', 'refuse');
      return done([{ type: 'negotiationUpdated', negotiationId: n.id, reaction: 'refused' }]);
    }
    if (n.kind === 'loan') return this.finalize(n, null);
    n.stage = 'player';
    return done([{ type: 'negotiationUpdated', negotiationId: n.id, reaction: 'accepted' }]);
  }

  acceptCounter({ negotiationId }: CommandMap['acceptCounter']): MarketResult {
    const n = this.find(negotiationId);
    if ('ok' in n) return n;
    if (n.stage === 'club' && n.clubCounter) {
      const buyer = this.world.clubs[this.careerId ?? ''];
      if (!buyer) return fail('noCareer');
      if (n.clubCounter.fee > buyer.finances.transferBudget) return fail('transferBudgetExceeded');
      if (!this.window().open) return fail('windowClosed');
      if (n.kind === 'transfer' && !this.host.approve('transfer', n.clubCounter.fee, n.id)) return fail('boardRejected');
      const counter = n.clubCounter;
      this.log(n, 'you', 'accept', counter.fee);
      return this.agreeWithClub(n, counter);
    }
    if (n.stage === 'player' && n.playerCounter) {
      const terms = n.playerCounter;
      const check = this.checkTerms(n, terms);
      if (check) return fail(check);
      this.log(n, 'you', 'accept', null, terms.wageWeekly);
      return this.finalize(n, terms);
    }
    return fail('wrongStage');
  }

  private validTerms(t: Terms): boolean {
    const ints = [t.wageWeekly, t.signingBonus, t.years].every(Number.isSafeInteger) && (t.releaseClause === null || Number.isSafeInteger(t.releaseClause));
    return ints && t.wageWeekly > 0 && t.signingBonus >= 0 && t.years >= 1 && t.years <= 5 && (t.releaseClause === null || t.releaseClause > 0);
  }

  private checkTerms(n: Negotiation, terms: Terms): EngineErrorCode | null {
    if (!this.validTerms(terms)) return 'invalidTerms';
    const career = this.careerId;
    const club = this.club(career);
    if (!career || !club) return 'noCareer';
    const p = this.world.players[n.playerId] as Player;
    const current = n.kind === 'renewal' ? (p.contract?.wageWeekly ?? 0) : 0;
    if (this.wageBill(career) - current + terms.wageWeekly > club.finances.wageBudgetWeekly) return 'wageBudgetExceeded';
    if (n.kind === 'transfer' && !this.window().open) return 'windowClosed';
    if ((n.kind === 'transfer' || n.kind === 'free') && this.host.squadOf(career).length >= MAX_SQUAD) return 'squadFull';
    return null;
  }

  submitTerms({ negotiationId, terms }: CommandMap['submitTerms']): MarketResult {
    const n = this.find(negotiationId);
    if ('ok' in n) return n;
    if (n.stage !== 'player') return fail('wrongStage');
    const check = this.checkTerms(n, terms);
    if (check) return fail(check);
    n.terms = terms;
    n.playerCounter = null;
    this.log(n, 'you', 'terms', null, terms.wageWeekly);
    const r = respondToTerms(n, terms);
    n.playerPatience = r.patience;
    n.playerRounds = r.rounds;
    if (r.reaction === 'brokenOff') {
      this.close(n, 'brokenOff', 'player', 'breakOff');
      return done([{ type: 'negotiationUpdated', negotiationId, reaction: 'brokenOff' }]);
    }
    if (r.reaction === 'countered') {
      n.playerCounter = r.counter;
      this.log(n, 'player', 'counter', null, r.counter?.wageWeekly ?? null);
      return done([{ type: 'negotiationUpdated', negotiationId, reaction: 'countered' }]);
    }
    this.log(n, 'player', 'accept', null, terms.wageWeekly);
    return this.finalize(n, terms);
  }

  withdrawNegotiation({ negotiationId }: CommandMap['withdrawNegotiation']): MarketResult {
    const n = this.find(negotiationId);
    if ('ok' in n) return n;
    this.close(n, 'withdrawn', 'you', 'withdraw');
    return done([{ type: 'negotiationUpdated', negotiationId, reaction: 'withdrawn' }]);
  }

  /** Assina: renovação, pré-contrato, livre, compra ou empréstimo. */
  private finalize(n: Negotiation, terms: Terms | null): MarketResult {
    const career = this.careerId as string;
    const p = this.world.players[n.playerId] as Player;
    const events: DomainEvent[] = [];
    if (n.kind !== 'renewal' && !this.host.canRegister(career)) return fail('transferBan');
    if (terms && terms.signingBonus > 0) this.host.treasury.debit(career, 'bonuses', terms.signingBonus);
    // Comissão do agente (GDD 5.5): sobre a taxa e o primeiro ano de salário.
    if (n.kind !== 'loan') {
      const commission = this.host.people.agentCommission(p, n.agreed?.fee ?? ZERO, terms?.wageWeekly ?? null);
      if (commission > 0) this.host.treasury.debit(career, 'agentFees', commission);
    }
    const contract = (t: Terms, from: GameDate = this.today): Contract => ({
      wageWeekly: t.wageWeekly,
      endDate: contractEndFor(from, t.years),
      releaseClause: t.releaseClause,
    });

    // Fecha antes de mover: `move` encerra como perdidas as conversas abertas.
    n.stage = 'closed';
    n.outcome = 'signed';
    n.playerCounter = null;
    this.log(n, 'you', 'signed', n.agreed?.fee ?? null, terms?.wageWeekly ?? null);
    switch (n.kind) {
      case 'renewal':
        p.contract = contract(terms as Terms);
        p.morale = clamp(p.morale + 5, 0, 100);
        break;
      case 'precontract': {
        const on = addDays(p.contract?.endDate ?? this.today, 1);
        this.m.pendingMoves.push({ playerId: p.id, toClubId: career, on, contract: contract(terms as Terms, on) });
        break;
      }
      case 'free':
        events.push(this.move(p, career, 'free', null, contract(terms as Terms)));
        break;
      case 'transfer':
        events.push(this.move(p, career, 'transfer', n.agreed, contract(terms as Terms)));
        break;
      case 'loan':
        events.push(this.move(p, career, 'loan', n.agreed, null));
        break;
    }
    this.m.shortlist = this.m.shortlist.filter((id) => id !== p.id);
    return done([{ type: 'negotiationUpdated', negotiationId: n.id, reaction: 'signed' }, ...events]);
  }

  /**
   * Move um jogador de clube. Paga a taxa (parcelas agendadas), a revenda
   * devida ao clube anterior, atualiza verbas e encerra conversas e
   * propostas que ficaram sem objeto.
   */
  move(p: Player, toClubId: string | null, kind: TransferRecord['kind'], bid: Bid | null, contract: Contract | null): DomainEvent {
    const fromClubId = p.clubId;
    const buyer = this.club(toClubId);
    const seller = this.club(fromClubId);
    const fee = bid?.fee ?? ZERO;

    if (kind === 'transfer' && buyer && seller && fee > 0) {
      const dates = installmentDates(this.today, bid?.installments ?? 1);
      const parts = splitInstallments(fee, dates.length);
      parts.forEach((amount, i) => {
        if (i === 0) this.pay(buyer, seller, amount);
        else this.m.installments.push({ dueDate: dates[i] as GameDate, fromClubId: buyer.id, toClubId: seller.id, amount });
      });
      buyer.finances.transferBudget = cents(Math.max(0, buyer.finances.transferBudget - fee));
      seller.finances.transferBudget = add(seller.finances.transferBudget, scale(fee, SALE_BUDGET_SHARE));
      const sellOnClub = this.club(p.sellOn?.clubId ?? null);
      if (p.sellOn && sellOnClub && sellOnClub.id !== buyer.id) this.pay(seller, sellOnClub, scale(fee, p.sellOn.pct / 100));
      p.sellOn = bid && bid.sellOnPct > 0 ? { clubId: seller.id, pct: bid.sellOnPct } : null;
    }
    if (kind === 'loan' && buyer && seller) {
      if (fee > 0) {
        this.pay(buyer, seller, fee);
        buyer.finances.transferBudget = cents(Math.max(0, buyer.finances.transferBudget - fee));
      }
      p.loan = { parentClubId: seller.id, until: this.loanEnd(), wageSharePct: bid?.wageSharePct ?? 100 };
    }

    p.clubId = toClubId;
    if (kind !== 'loan' && kind !== 'loanReturn') p.contract = contract;
    if (kind === 'loanReturn') p.loan = null;
    if (toClubId) p.morale = clamp(p.morale + 8, 0, 100);
    p.suspendedMatches = 0;
    delete this.m.listings[p.id];

    this.m.transfers.push({ date: this.today, playerId: p.id, fromClubId, toClubId, kind, fee });
    for (const n of this.m.negotiations) {
      if (n.playerId === p.id && n.stage !== 'closed') this.close(n, 'lost', 'club', 'lost');
    }
    for (const o of this.m.offers) if (o.playerId === p.id && o.status === 'pending') o.status = 'withdrawn';
    this.host.reindex();
    const career = this.careerId;
    return {
      type: 'transferCompleted',
      playerId: p.id,
      fromClubId,
      toClubId,
      kind,
      fee,
      involvesCareerClub: career !== null && (fromClubId === career || toClubId === career),
    };
  }

  private pay(from: Club, to: Club, amount: Cents): void {
    this.host.treasury.move(from.id, to.id, amount);
  }

  /** Empréstimos vão até o fim do ano (fim da temporada brasileira). */
  private loanEnd(): GameDate {
    return gameDate(toYmd(this.today).year, 12, 31);
  }

  releasePlayer({ playerId }: CommandMap['releasePlayer']): MarketResult {
    const p = this.world.players[playerId];
    if (!p) return fail('unknownPlayer');
    const career = this.careerId;
    const club = this.club(career);
    if (!career || !club || p.clubId !== career) return fail('notOwnPlayer');
    if (p.loan) return fail('onLoan');
    if (this.host.squadOf(career).length <= MIN_SQUAD) return fail('squadTooSmall');
    const cost = p.contract ? releaseCost(p.contract, this.today) : ZERO;
    this.host.treasury.debit(club.id, 'severance', cost);
    const event = this.move(p, null, 'released', null, null);
    p.morale = 50;
    return done([event]);
  }

  scoutPlayer({ playerId }: CommandMap['scoutPlayer']): MarketResult {
    const p = this.world.players[playerId];
    if (!p) return fail('unknownPlayer');
    const club = this.club(this.careerId);
    if (!club) return fail('noCareer');
    if (this.knowledgeOf(p) >= FULL_KNOWLEDGE) return fail('alreadyKnown');
    if (this.m.missions.some((x) => x.playerId === playerId)) return fail('alreadyScouting');
    if (this.m.missions.length >= MAX_MISSIONS) return fail('scoutsBusy');
    const cost = cents(MISSION_COST_CENTS);
    this.host.treasury.debit(club.id, 'operations', cost);
    this.m.missions.push({ playerId, startedOn: this.today, until: addDays(this.today, this.host.people.missionDays()), cost });
    return done([{ type: 'scoutSent', playerId }]);
  }

  // ------------------------------------------------------ propostas recebidas

  respondOffer({ offerId, action, fee }: CommandMap['respondOffer']): MarketResult {
    const o = this.m.offers.find((x) => x.id === offerId);
    if (!o) return fail('unknownOffer');
    if (o.status !== 'pending') return fail('offerClosed');
    if (action === 'reject') {
      o.status = 'rejected';
      return done([{ type: 'offerUpdated', offerId, status: 'rejected' }]);
    }
    if (action === 'counter') {
      if (fee === undefined || !Number.isSafeInteger(fee) || fee <= 0 || o.kind === 'loan') return fail('invalidBid');
      if (fee <= o.maxFee) return this.acceptOffer(o, fee);
      if (o.rounds >= 1) {
        o.status = 'withdrawn';
        return done([{ type: 'offerUpdated', offerId, status: 'withdrawn' }]);
      }
      // A IA sobe uma vez, até o meio do caminho entre a proposta e o teto.
      o.rounds += 1;
      o.bid = { ...o.bid, fee: roundFee((o.bid.fee + o.maxFee) / 2) };
      o.expiresOn = addDays(this.today, OFFER_DAYS);
      return done([{ type: 'offerUpdated', offerId, status: 'pending' }]);
    }
    return this.acceptOffer(o, o.bid.fee);
  }

  private acceptOffer(o: Offer, fee: Cents): MarketResult {
    const p = this.world.players[o.playerId];
    const buyer = this.club(o.fromClubId);
    const career = this.careerId;
    if (!p || !buyer || !career || p.clubId !== career) return fail('notOwnPlayer');
    if (p.loan) return fail('onLoan');
    if (!this.window().open) return fail('windowClosed');
    if (this.host.squadOf(career).length <= MIN_SQUAD) return fail('squadTooSmall');
    const careerClub = this.world.clubs[career] as Club;
    const listed = this.m.listings[p.id];
    const interest =
      60 + (buyer.reputation - careerClub.reputation) * (0.5 + p.personality.ambition / 20) + (listed ? 20 : 0) + (p.morale < 40 ? 15 : 0) + this.host.rng.int(-10, 10);
    if (interest < REFUSE_INTEREST) {
      o.status = 'playerRefused';
      return done([{ type: 'offerUpdated', offerId: o.id, status: 'playerRefused' }]);
    }
    o.status = 'accepted';
    o.bid = { ...o.bid, fee };
    const event =
      o.kind === 'loan' ? this.move(p, buyer.id, 'loan', o.bid, null) : this.move(p, buyer.id, 'transfer', o.bid, this.aiContract(p, buyer));
    return done([{ type: 'offerUpdated', offerId: o.id, status: 'accepted' }, event]);
  }

  /**
   * Renovação de um clube da IA: quase sempre fica quem está no nível do
   * elenco; veteranos e reservas bem abaixo da média saem mais. O salário sobe
   * até 10% e o contrato ganha anos na mesma data (30/06 na Europa).
   */
  private aiRenewal(p: Player): Contract | null {
    if (!p.clubId || !p.contract) return null;
    const age = ageOn(p.birthDate, this.today);
    const squad = this.host.squadOf(p.clubId);
    const mean = squad.reduce((s, x) => s + x.ability, 0) / Math.max(1, squad.length);
    let chance = age >= 34 ? 0.25 : age >= 31 ? 0.6 : 0.85;
    if (p.ability < mean - 20) chance *= 0.4;
    if (squad.length <= 20) chance = Math.max(chance, 0.9);
    if (!this.host.rng.chance(chance)) return null;
    const [minY, maxY] = yearsRange(age);
    const { year, month, day } = toYmd(p.contract.endDate);
    const years = this.host.rng.int(minY, Math.min(maxY, 3));
    return {
      wageWeekly: cents(Math.round((p.contract.wageWeekly * (1 + this.host.rng.int(0, 10) / 100)) / 5_000) * 5_000),
      endDate: gameDate(year + years, month, month === 2 && day === 29 ? 28 : day),
      releaseClause: null,
    };
  }

  private aiContract(p: Player, club: Club): Contract {
    const [minY, maxY] = yearsRange(ageOn(p.birthDate, this.today));
    return { wageWeekly: expectedWeeklyWage(p.ability, club.reputation), endDate: contractEndFor(this.today, this.host.rng.int(minY, maxY)), releaseClause: null };
  }

  // ---------------------------------------------------------------- o dia

  /** Rotina diária do mercado, antes dos jogos do dia. */
  onDay(): DomainEvent[] {
    const today = this.today;
    const events: DomainEvent[] = [];
    const m = this.m;

    // Parcelas vencidas.
    const due = m.installments.filter((i) => i.dueDate <= today);
    if (due.length) {
      m.installments = m.installments.filter((i) => i.dueDate > today);
      for (const i of due) {
        const from = this.club(i.fromClubId);
        const to = this.club(i.toClubId);
        if (from && to) this.host.payInstallment(i);
      }
    }

    // Pré-contratos que começam hoje.
    const arriving = m.pendingMoves.filter((x) => x.on <= today);
    if (arriving.length) {
      m.pendingMoves = m.pendingMoves.filter((x) => x.on > today);
      for (const a of arriving) {
        const p = this.world.players[a.playerId];
        if (p) events.push(this.move(p, a.toClubId, 'free', null, a.contract));
      }
    }

    // A IA renova a maioria dos contratos três semanas antes do fim.
    for (const p of Object.values(this.world.players)) {
      if (p.loan || !p.clubId || p.clubId === this.careerId || !p.contract) continue;
      if (p.contract.endDate - today !== AI_RENEWAL_NOTICE_DAYS) continue;
      const renewed = this.aiRenewal(p);
      if (renewed) p.contract = renewed;
    }

    for (const p of Object.values(this.world.players)) {
      if (p.loan && p.loan.until < today) {
        events.push(this.move(p, p.loan.parentClubId, 'loanReturn', null, null));
      } else if (!p.loan && p.clubId && p.contract && p.contract.endDate < today) {
        events.push(this.move(p, null, 'expired', null, null));
      }
    }

    // Olheiros que voltam.
    const back = m.missions.filter((x) => x.until <= today);
    if (back.length) {
      m.missions = m.missions.filter((x) => x.until > today);
      for (const b of back) {
        m.knowledge[b.playerId] = FULL_KNOWLEDGE;
        events.push({ type: 'scoutReport', playerId: b.playerId });
      }
    }

    for (const o of m.offers) {
      if (o.status === 'pending' && o.expiresOn < today) {
        o.status = 'expired';
        events.push({ type: 'offerUpdated', offerId: o.id, status: 'expired' });
      }
    }

    if (toYmd(today).day === 1) this.revalue();
    if (weekday(today) === 1 && this.window().open) {
      events.push(...this.aiWeek());
      events.push(...this.aiOffers());
    }
    return events.filter((e) => e.type !== 'transferCompleted' || e.involvesCareerClub);
  }

  /** Valor de mercado recalculado todo dia 1 (GDD 8.3), com a forma recente. */
  revalue(): void {
    const today = this.today;
    for (const p of Object.values(this.world.players)) {
      const yearsLeft = p.contract ? Math.max(0, (p.contract.endDate - today) / 365) : 0;
      const base = marketValue({ ability: p.ability, potential: p.potential, age: ageOn(p.birthDate, today), contractYearsLeft: yearsLeft });
      const form = p.stats.apps >= 5 ? clamp(1 + (p.stats.ratingSum / p.stats.apps - 65) / 50, 0.85, 1.2) : 1;
      p.value = roundFee(base * form);
    }
  }

  /** Quem enfrentou seu time fica um pouco mais conhecido. */
  afterMatch(report: MatchReport, homeId: string, awayId: string): void {
    const career = this.careerId;
    if (!career || (homeId !== career && awayId !== career)) return;
    const opponents = homeId === career ? report.lineups.away : report.lineups.home;
    for (const line of opponents) {
      const k = this.m.knowledge[line.playerId] ?? 0;
      if (k < MATCH_KNOWLEDGE_CAP) this.m.knowledge[line.playerId] = Math.min(MATCH_KNOWLEDGE_CAP, k + Math.round(MATCH_KNOWLEDGE * this.host.people.matchKnowledge()));
    }
  }

  // ------------------------------------------------------------------ IA

  /** Posição mais carente do elenco, comparada ao modelo de 26 jogadores. */
  neededRole(clubId: string): Player['positions'][number] | null {
    const squad = this.host.squadOf(clubId);
    let best: Player['positions'][number] | null = null;
    let worst = Infinity;
    for (const [role, count] of SQUAD_TEMPLATE) {
      const have = squad.filter((p) => p.positions[0] === role).length;
      const deficit = have - count;
      if (deficit < worst) {
        worst = deficit;
        best = role;
      }
    }
    return worst < 0 ? best : this.weakestRole(clubId);
  }

  private weakestRole(clubId: string): Player['positions'][number] | null {
    const squad = this.host.squadOf(clubId);
    let role: Player['positions'][number] | null = null;
    let low = Infinity;
    for (const [r] of SQUAD_TEMPLATE) {
      const best = Math.max(0, ...squad.filter((p) => p.positions[0] === r).map((p) => p.ability));
      if (best < low) {
        low = best;
        role = r;
      }
    }
    return role;
  }

  /** Preço que um clube da IA cobra de outro. */
  aiAskingFee(p: Player): Cents {
    return roundFee(p.value * importanceFactor(this.squadRank(p)) * 1.05);
  }

  /** Semana de mercado da IA (GDD 8.5): cada clube avalia uma carência. */
  aiWeek(): DomainEvent[] {
    const career = this.careerId;
    const rng = this.host.rng;
    const events: DomainEvent[] = [];
    let moves = 0;
    const clubs = rng.shuffle(Object.keys(this.world.clubs).filter((id) => id !== career));
    for (const clubId of clubs) {
      if (moves >= AI_MOVES_PER_WEEK) break;
      if (!rng.chance(AI_ACTIVITY)) continue;
      const club = this.world.clubs[clubId] as Club;
      if (this.host.squadOf(clubId).length >= MAX_SQUAD) continue;
      if (!this.host.canRegister(clubId) || club.finances.balance < 0) continue;
      const role = this.neededRole(clubId);
      if (!role) continue;
      const level = this.squadLevel(clubId);
      const wageRoom = club.finances.wageBudgetWeekly - this.wageBill(clubId);
      let pick: { p: Player; fee: Cents } | null = null;
      for (const p of Object.values(this.world.players)) {
        if (p.positions[0] !== role || p.clubId === clubId || p.loan || p.retired || this.isPendingMove(p.id)) continue;
        if (career && p.clubId === career) continue;
        if (p.ability < level - 3 || p.ability > level + 20) continue;
        if (p.clubId && this.host.squadOf(p.clubId).length <= MIN_SQUAD) continue;
        const fee = p.clubId ? this.aiAskingFee(p) : ZERO;
        if (fee > club.finances.transferBudget) continue;
        if (expectedWeeklyWage(p.ability, club.reputation) > wageRoom) continue;
        if (!pick || p.ability > pick.p.ability) pick = { p, fee };
      }
      if (!pick) continue;
      const kind = pick.p.clubId ? 'transfer' : 'free';
      const bid: Bid = { fee: pick.fee, installments: 1, sellOnPct: 0, wageSharePct: 100 };
      events.push(this.move(pick.p, clubId, kind, kind === 'transfer' ? bid : null, this.aiContract(pick.p, club)));
      moves++;
    }
    return events;
  }

  /** Propostas da IA pelos jogadores do seu clube. */
  aiOffers(): DomainEvent[] {
    const career = this.careerId;
    if (!career) return [];
    const rng = this.host.rng;
    const events: DomainEvent[] = [];
    const squad = rng.shuffle(this.host.squadOf(career).filter((p) => !p.loan));
    for (const p of squad) {
      if (events.length >= AI_OFFERS_PER_WEEK) break;
      if (this.m.offers.some((o) => o.playerId === p.id && o.status === 'pending')) continue;
      const listing = this.m.listings[p.id];
      const rank = this.squadRank(p);
      const chance = listing?.transfer ? 0.3 : listing?.loan ? 0.25 : rank < 5 ? 0.04 : 0.015;
      if (!rng.chance(chance)) continue;
      const kind: Offer['kind'] = listing?.loan && !listing.transfer ? 'loan' : 'transfer';
      const buyers = Object.values(this.world.clubs).filter((c) => {
        if (c.id === career || this.host.squadOf(c.id).length >= MAX_SQUAD) return false;
        if (!this.host.canRegister(c.id) || c.finances.balance < 0) return false;
        const level = this.squadLevel(c.id);
        if (p.ability < level - 25 || p.ability > level + 15) return false;
        return kind === 'loan' || c.finances.transferBudget >= p.value * 0.8;
      });
      if (!buyers.length) continue;
      const buyer = rng.pick(buyers);
      const fee = kind === 'loan' ? ZERO : roundFee(p.value * rng.range(0.7, 1.0) * (listing?.transfer ? 0.9 : 1.1));
      const maxFee = kind === 'loan' ? ZERO : cents(Math.min(buyer.finances.transferBudget, Math.max(fee, roundFee(p.value * rng.range(1.0, 1.35)))));
      const offer: Offer = {
        id: this.nextId('o'),
        playerId: p.id,
        fromClubId: buyer.id,
        kind,
        bid: { fee, installments: 1, sellOnPct: 0, wageSharePct: kind === 'loan' ? rng.pick([50, 75, 100]) : 100 },
        receivedOn: this.today,
        expiresOn: addDays(this.today, OFFER_DAYS),
        status: 'pending',
        rounds: 0,
        maxFee,
      };
      this.m.offers.push(offer);
      events.push({ type: 'offerReceived', offerId: offer.id });
    }
    return events;
  }
}
