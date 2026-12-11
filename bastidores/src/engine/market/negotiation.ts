import { cents, type Cents } from '../core/money';
import type { Rng } from '../core/rng';
import type { Bid, Negotiation, Terms } from '../state/world';
import { expectedWeeklyWage } from './valuation';

/**
 * Regras de negociação (GDD 5.1). Funções puras: recebem o estado da
 * conversa e a proposta, devolvem a reação e o novo estado. Os limites do
 * outro lado (preço mínimo, salário mínimo, paciência) são secretos.
 */

/** Rodadas com o clube e com o jogador antes de a conversa morrer. */
export const MAX_ROUNDS = 3;
/** Abaixo desta fração do preço pedido a proposta ofende. */
export const LOWBALL_RATIO = 0.5;
/** Desconto do vendedor por parcela além da primeira. */
export const INSTALLMENT_DISCOUNT = 0.03;
/** Quanto o vendedor valoriza cada ponto de % de revenda (fração da taxa). */
export const SELL_ON_WEIGHT = 0.3;
/** O jogador não aceita salário-base abaixo desta fração do mínimo, mesmo com luvas. */
export const WAGE_FLOOR_RATIO = 0.85;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Arredonda taxas: €5 mil abaixo de €250 mil, €25 mil acima. */
export function roundFee(value: number): Cents {
  const euros = value / 100;
  const step = euros < 250_000 ? 5_000 : 25_000;
  return cents(Math.max(0, Math.round(euros / step) * step) * 100);
}

/** Arredonda salários semanais: €50 abaixo de €10 mil, €500 acima. */
export function roundWage(value: number): Cents {
  const euros = value / 100;
  const step = euros < 10_000 ? 50 : 500;
  return cents(Math.max(step, Math.round(euros / step) * step) * 100);
}

// ---------------------------------------------------------------- vendedor

export interface SellerContext {
  readonly value: Cents;
  /** Posição do jogador no elenco por habilidade (0 = melhor). */
  readonly squadRank: number;
  readonly contractDaysLeft: number;
  /** Saldo negativo deixa o vendedor mais flexível. */
  readonly sellerBalance: Cents;
}

export interface SellerStance {
  readonly askFee: Cents;
  readonly minFee: Cents;
  readonly minWageSharePct: number;
  readonly patience: number;
}

export function importanceFactor(squadRank: number): number {
  if (squadRank < 11) return 1.35;
  if (squadRank < 16) return 1.15;
  return 1;
}

export function sellerStance(ctx: SellerContext, rng: Rng): SellerStance {
  const contract = ctx.contractDaysLeft < 183 ? 0.7 : ctx.contractDaysLeft < 365 ? 0.85 : 1;
  const finance = ctx.sellerBalance < 0 ? 0.85 : 1;
  const ask = roundFee(ctx.value * importanceFactor(ctx.squadRank) * contract * finance);
  const min = roundFee(ask * rng.range(0.82, 0.95));
  // Titulares só saem emprestados se o outro clube pagar o salário inteiro.
  const minWageSharePct = ctx.squadRank < 11 ? 100 : ctx.squadRank < 16 ? 75 : 50;
  return { askFee: ask, minFee: cents(Math.min(min, ask)), minWageSharePct, patience: 40 + rng.int(0, 40) };
}

/** Valor que o vendedor enxerga numa proposta: parcelas descontam, revenda soma. */
export function effectiveFee(bid: Bid): number {
  const installments = 1 - INSTALLMENT_DISCOUNT * (bid.installments - 1);
  return bid.fee * installments + bid.fee * (bid.sellOnPct / 100) * SELL_ON_WEIGHT;
}

export type ClubReaction = 'accepted' | 'countered' | 'brokenOff';

export interface ClubResponse {
  readonly reaction: ClubReaction;
  readonly counter: Bid | null;
  readonly patience: number;
  readonly rounds: number;
  /** A proposta foi tão baixa que irritou o vendedor. */
  readonly insulted: boolean;
}

type ClubSide = Pick<Negotiation, 'kind' | 'sellerPatience' | 'clubRounds'> & {
  readonly hidden: Pick<Negotiation['hidden'], 'askFee' | 'minFee' | 'minWageSharePct'>;
};

/** Resposta do clube vendedor a uma proposta de transferência ou empréstimo. */
export function respondToBid(n: ClubSide, bid: Bid, releaseClause: Cents | null): ClubResponse {
  const rounds = n.clubRounds + 1;
  const { askFee, minFee, minWageSharePct } = n.hidden;

  if (n.kind === 'loan') {
    const ok = bid.fee >= minFee && bid.wageSharePct >= minWageSharePct;
    if (ok) return { reaction: 'accepted', counter: null, patience: n.sellerPatience, rounds, insulted: false };
    const patience = n.sellerPatience - 20;
    if (patience <= 0 || rounds >= MAX_ROUNDS) return { reaction: 'brokenOff', counter: null, patience, rounds, insulted: false };
    const counter: Bid = { ...bid, fee: cents(Math.max(bid.fee, minFee)), wageSharePct: Math.max(bid.wageSharePct, minWageSharePct) };
    return { reaction: 'countered', counter, patience, rounds, insulted: false };
  }

  // Cláusula de rescisão paga à vista: o clube não pode recusar.
  if (releaseClause !== null && bid.fee >= releaseClause && bid.installments === 1) {
    return { reaction: 'accepted', counter: null, patience: n.sellerPatience, rounds, insulted: false };
  }
  const effective = effectiveFee(bid);
  if (effective >= minFee) return { reaction: 'accepted', counter: null, patience: n.sellerPatience, rounds, insulted: false };

  const ratio = askFee > 0 ? effective / askFee : 1;
  const insulted = ratio < LOWBALL_RATIO;
  const patience = n.sellerPatience - (insulted ? 45 : 15 + Math.round((1 - ratio) * 30));
  if (patience <= 0 || rounds >= MAX_ROUNDS) return { reaction: 'brokenOff', counter: null, patience, rounds, insulted };

  // A contraproposta desce do preço pedido rumo ao mínimo a cada rodada,
  // e já compensa as parcelas pedidas para chegar ao mesmo valor efetivo.
  const target = askFee - (askFee - minFee) * (rounds / MAX_ROUNDS);
  const perUnit = effectiveFee({ ...bid, fee: cents(100_00) }) / 100_00;
  const fee = roundFee(Math.max(target, minFee) / perUnit);
  return { reaction: 'countered', counter: { ...bid, fee: cents(Math.max(fee, bid.fee)) }, patience, rounds, insulted };
}

// ---------------------------------------------------------------- jogador

export interface PlayerContext {
  readonly ability: number;
  readonly age: number;
  readonly ambition: number;
  readonly loyalty: number;
  readonly morale: number;
  readonly buyerReputation: number;
  /** Reputação do clube atual; null para livres. */
  readonly currentReputation: number | null;
  readonly currentWage: Cents | null;
  readonly kind: Negotiation['kind'];
}

export interface PlayerStance {
  readonly askWage: Cents;
  readonly minWage: Cents;
  readonly minYears: number;
  readonly maxYears: number;
  readonly patience: number;
  /** Interesse em conversar (0 a 100). Abaixo de REFUSE_INTEREST ele recusa. */
  readonly interest: number;
}

export const REFUSE_INTEREST = 25;

export function yearsRange(age: number): readonly [number, number] {
  if (age >= 32) return [1, 2];
  if (age >= 29) return [1, 3];
  if (age <= 23) return [2, 5];
  return [1, 5];
}

export function playerStance(ctx: PlayerContext, rng: Rng): PlayerStance {
  let ask = expectedWeeklyWage(ctx.ability, ctx.buyerReputation) * (0.9 + ctx.ambition / 50);
  if (ctx.currentReputation !== null && ctx.buyerReputation < ctx.currentReputation) {
    ask *= 1 + (ctx.currentReputation - ctx.buyerReputation) / 100;
  }
  if (ctx.kind === 'free') ask *= 0.9;
  if (ctx.currentWage !== null) ask = Math.max(ask, ctx.currentWage * (ctx.kind === 'renewal' ? 1 : 1.05));
  const askWage = roundWage(ask);
  const minWage = roundWage(askWage * rng.range(0.85, 0.93));
  const [minYears, maxYears] = yearsRange(ctx.age);

  let interest: number;
  if (ctx.kind === 'renewal') {
    interest = 55 + (ctx.morale - 50) * 0.6 + (ctx.loyalty - 10) * 2 + (ctx.age >= 31 ? 15 : 0) + rng.int(-10, 10);
  } else {
    const step = ctx.buyerReputation - (ctx.currentReputation ?? 0);
    interest = 60 + step * (0.5 + ctx.ambition / 20) + rng.int(-15, 15);
  }
  return { askWage, minWage: cents(Math.min(minWage, askWage)), minYears, maxYears, patience: 50 + rng.int(0, 30), interest: clamp(Math.round(interest), 0, 100) };
}

/** Salário semanal equivalente, somando as luvas diluídas no contrato. */
export function weeklyPackage(terms: Terms): number {
  return terms.wageWeekly + terms.signingBonus / (52 * terms.years);
}

export type PlayerReaction = 'accepted' | 'countered' | 'brokenOff';

export interface PlayerResponse {
  readonly reaction: PlayerReaction;
  readonly counter: Terms | null;
  readonly patience: number;
  readonly rounds: number;
}

type PlayerSide = Pick<Negotiation, 'playerPatience' | 'playerRounds'> & {
  readonly hidden: Pick<Negotiation['hidden'], 'askWage' | 'minWage' | 'minYears' | 'maxYears'>;
};

export function respondToTerms(n: PlayerSide, terms: Terms): PlayerResponse {
  const rounds = n.playerRounds + 1;
  const { askWage, minWage, minYears, maxYears } = n.hidden;
  const yearsOk = terms.years >= minYears && terms.years <= maxYears;
  const pkg = weeklyPackage(terms);
  if (yearsOk && pkg >= minWage && terms.wageWeekly >= minWage * WAGE_FLOOR_RATIO) {
    return { reaction: 'accepted', counter: null, patience: n.playerPatience, rounds };
  }
  const gap = clamp(1 - pkg / askWage, 0, 1);
  const patience = n.playerPatience - (gap > 0.4 ? 40 : 12 + Math.round(gap * 40));
  if (patience <= 0 || rounds >= MAX_ROUNDS) return { reaction: 'brokenOff', counter: null, patience, rounds };
  const wantedPkg = askWage - (askWage - minWage) * (rounds / MAX_ROUNDS);
  const bonusWeekly = terms.signingBonus / (52 * clamp(terms.years, minYears, maxYears));
  const wage = roundWage(Math.max(wantedPkg - bonusWeekly, minWage * WAGE_FLOOR_RATIO, terms.wageWeekly));
  const counter: Terms = { ...terms, wageWeekly: wage, years: clamp(terms.years, minYears, maxYears) };
  return { reaction: 'countered', counter, patience, rounds };
}
