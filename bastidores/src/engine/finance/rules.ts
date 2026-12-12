import { cents, type Cents } from '../core/money';
import type { FfpRules, FinanceRules } from '../data/schemas';
import type { SponsorSlot } from '../state/world';

/**
 * Regras financeiras puras (GDD 6). Tudo em centavos inteiros; valores
 * anuais são divididos por mês pelo serviço. Nenhuma regra sorteia nada.
 */

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

function round(v: number): Cents {
  return cents(Math.round(v));
}

/** Arredonda para baixo em múltiplos de `step` centavos (valores "de contrato"). */
export function roundTo(v: number, step: number): Cents {
  return cents(Math.max(0, Math.round(v / step) * step));
}

// --------------------------------------------------------------- receitas

/** Cota anual de TV: parte fixa igual para todos e bolo variável pela posição (1º leva mais). */
export function tvAnnual(rules: FinanceRules, position: number, teams: number, tier = 1): Cents {
  const pos = clamp(position, 1, teams);
  const weightSum = (teams * (teams + 1)) / 2;
  return round((rules.tv.fixedPerClubCents + (rules.tv.variablePoolCents * (teams - pos + 1)) / weightSum) * tierScale(rules, tier));
}

/** Multiplicador da divisão (a última da lista vale para as de baixo). */
export function tierScale(rules: Pick<FinanceRules, 'tierScale'>, tier: number): number {
  const table = rules.tierScale;
  return table[Math.min(table.length, Math.max(1, tier)) - 1] ?? 1;
}

/** Premiação da liga pela posição final. */
export function prizeFor(rules: FinanceRules, position: number, tier = 1): Cents {
  const table = rules.prizeByPositionCents;
  return cents(Math.round((table[Math.min(table.length, Math.max(1, position)) - 1] ?? 0) * tierScale(rules, tier)));
}

/** Efeito do preço sobre a procura: (referência ÷ preço)^elasticidade, limitado a 0,2–1,8. */
export function priceFactor(price: number, reference: number, elasticity: number): number {
  if (price <= 0) return 1.8;
  return clamp((reference / price) ** elasticity, 0.2, 1.8);
}

/** Preço médio de referência do ingresso para um clube (clubes grandes cobram mais). */
export function referenceTicket(rules: FinanceRules, reputation: number): Cents {
  return roundTo(rules.ticket.referenceCents * (0.6 + reputation / 125), 50);
}

/**
 * Ocupação esperada do estádio antes do acaso: reputação dos dois clubes,
 * humor da torcida (0–100), fase recente (−1 a 1) e preço.
 */
export function crowdDemand(input: {
  homeReputation: number;
  awayReputation: number;
  fanMood: number;
  form: number;
  rivalry: boolean;
  priceFactor: number;
}): number {
  const base = 0.32 + input.homeReputation / 220 + (input.awayReputation - 60) / 400;
  const mood = (input.fanMood - 50) / 400;
  const form = input.form * 0.06;
  const derby = input.rivalry ? 0.12 : 0;
  return clamp((base + mood + form + derby) * input.priceFactor, 0.08, 1);
}

/** Sócios que o clube atrairia com este preço e este humor da torcida. */
export function targetMembers(rules: FinanceRules, fanBaseThousands: number, price: number, fanMood: number): number {
  const m = rules.membership;
  const base = m.baseRate * Math.max(1, fanBaseThousands) ** m.exponent;
  const mood = 0.6 + (fanMood / 100) * 0.8;
  return Math.max(0, Math.round(base * priceFactor(price, m.referenceCents, m.elasticity) * mood));
}

/** Sócios do mês seguinte: anda uma parte da distância até o alvo. */
export function nextMembers(current: number, target: number, drift: number): number {
  return Math.max(0, Math.round(current + (target - current) * drift));
}

/** Camisas vendidas no mês: torcida, preço e estrelas do elenco (fator 0,7 a 1,6). */
export function monthlyShirts(rules: FinanceRules, fanBaseThousands: number, price: number, starFactor: number): number {
  const m = rules.merch;
  return Math.max(0, Math.round(((fanBaseThousands * m.shirtsPerThousandFans) / 12) * priceFactor(price, m.referenceShirtCents, m.elasticity) * starFactor));
}

/** Parte das vendas que fica com o clube (royalties da fornecedora). */
export function merchIncome(shirts: number, price: number, royaltyPct: number): Cents {
  return round((shirts * price * royaltyPct) / 100);
}

/** Fator de estrelas para a loja a partir do nível médio (1–5) dos três melhores. */
export function starFactor(topStarsAverage: number): number {
  return clamp(0.7 + (topStarsAverage - 2) * 0.3, 0.7, 1.6);
}

/** Valor anual de referência de cada espaço de patrocínio pela reputação. */
export function sponsorValue(rules: FinanceRules, slot: SponsorSlot, reputation: number): Cents {
  const master = rules.sponsorship.masterBaseCents + rules.sponsorship.masterTopCents * (clamp(reputation, 1, 100) / 100) ** 3;
  return roundTo(master * (rules.sponsorship.slotShares[slot] ?? 0), 1_000_000);
}

// --------------------------------------------------------------- despesas

/** Manutenção de estádio e CT, administração e base: custo anual. */
export function operationsAnnual(rules: FinanceRules, capacity: number, reputation: number, tier = 1): Cents {
  const o = rules.operations;
  // Divisões de baixo têm estrutura menor: o custo cai com a raiz da escala da divisão.
  return round((o.baseYearCents + capacity * o.perSeatYearCents + reputation * o.perReputationYearCents) * Math.sqrt(tierScale(rules, tier)));
}

// ---------------------------------------------------------------- dívidas

/** Parcela fixa (tabela Price) de um empréstimo. */
export function amortizedPayment(principal: Cents, annualBp: number, months: number): Cents {
  if (months <= 0) throw new RangeError('months must be positive');
  const r = annualBp / 10_000 / 12;
  if (r === 0) return cents(Math.ceil(principal / months));
  return cents(Math.ceil((principal * r) / (1 - (1 + r) ** -months)));
}

/** Juros de um mês sobre o saldo devedor. */
export function monthlyInterest(outstanding: Cents, annualBp: number): Cents {
  return round((outstanding * annualBp) / 10_000 / 12);
}

/**
 * Juros do banco ao ano (pontos-base): base + risco pela dívida ÷ receita,
 * menos a habilidade do diretor em Gestão financeira (1–20). Mínimo de 4%.
 */
export function loanRateBp(rules: FinanceRules, debtToRevenue: number, financeAttribute: number): number {
  const d = rules.debt;
  const risk = d.bankRiskBp * clamp(debtToRevenue, 0, 1.5);
  return Math.max(400, Math.round(d.bankBaseAnnualBp + risk - (financeAttribute - 10) * d.financeAttributeBp));
}

/** Quanto o banco ainda empresta: parte da receita anual menos o que já se deve ao banco. */
export function loanLimit(rules: FinanceRules, annualRevenue: Cents, bankDebt: Cents): Cents {
  return roundTo(Math.max(0, annualRevenue * rules.debt.maxRevenueShare - bankDebt), 10_000_000);
}

/** Desconto para antecipar receita (pontos-base), menor com boa gestão financeira. */
export function advanceDiscountBp(rules: FinanceRules, financeAttribute: number): number {
  return Math.max(200, Math.round(rules.advance.discountBp - (financeAttribute - 10) * rules.advance.financeAttributeBp));
}

/** Cheque especial: até onde o caixa pode ficar negativo antes de atrasar salários. */
export function overdraftLimit(rules: FinanceRules, annualRevenue: Cents): Cents {
  return roundTo(annualRevenue * rules.debt.overdraftRevenueShare, 1_000_000);
}

// --------------------------------------------------------------- orçamento

/** Remanejar (GDD 6.3): €X de transferências viram X ÷ semanas por semana de folha, e vice-versa. */
export function transferToWage(amount: Cents, weeks: number): Cents {
  return cents(Math.floor(amount / weeks));
}

export function wageToTransfer(weekly: Cents, weeks: number): Cents {
  return cents(weekly * weeks);
}

// --------------------------------------------------------- fair play (6.5)

export type FfpStatus = 'ok' | 'warning' | 'breach';

export interface FfpMetrics {
  /** Dias com salários atrasados (0 = em dia). */
  readonly arrearsDays: number;
  /** Dias da parcela de transferência mais atrasada (0 = nenhuma). */
  readonly overdueDays: number;
  /** Custo do elenco (salários + amortização de compras) nos últimos 12 meses. */
  readonly squadCost: Cents;
  /** Receita dos últimos 12 meses (sem empréstimos). */
  readonly revenue: Cents;
  /** Prejuízo somado das últimas três temporadas (positivo = prejuízo). */
  readonly losses3y: Cents;
}

/**
 * Situação no fair play da região: Brasil exige salários e acordos em dia;
 * UEFA limita custo do elenco ÷ receita; Inglaterra limita o prejuízo de 3 anos.
 */
export function ffpStatus(rules: FfpRules, m: FfpMetrics): FfpStatus {
  switch (rules.regime) {
    case 'bra': {
      if (m.overdueDays > rules.overdueGraceDays || m.arrearsDays > rules.arrearsGraceDays) return 'breach';
      return m.overdueDays > 0 || m.arrearsDays > 0 ? 'warning' : 'ok';
    }
    case 'uefa': {
      if (m.revenue <= 0) return m.squadCost > 0 ? 'breach' : 'ok';
      const ratio = m.squadCost / m.revenue;
      if (ratio > rules.squadCostRatioMax) return 'breach';
      return ratio > rules.warningRatio ? 'warning' : 'ok';
    }
    case 'eng': {
      if (m.losses3y > rules.lossLimitCents) return 'breach';
      return m.losses3y > rules.lossLimitCents * rules.warningShare ? 'warning' : 'ok';
    }
  }
}
