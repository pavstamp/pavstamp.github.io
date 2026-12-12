import { describe, expect, it } from 'vitest';
import { cents } from '../core/money';
import type { FfpRules } from '../data/schemas';
import { loadGameData } from '../world/data';
import {
  advanceDiscountBp,
  amortizedPayment,
  crowdDemand,
  ffpStatus,
  loanLimit,
  loanRateBp,
  merchIncome,
  monthlyInterest,
  nextMembers,
  priceFactor,
  prizeFor,
  sponsorValue,
  starFactor,
  targetMembers,
  transferToWage,
  tvAnnual,
  wageToTransfer,
  type FfpMetrics,
} from './rules';

const data = loadGameData();
const rules = data.financeRules['BRA']!;
const regime = <R extends FfpRules['regime']>(r: R) => data.ffpRules.find((x) => x.regime === r) as Extract<FfpRules, { regime: R }>;
const clean: FfpMetrics = { arrearsDays: 0, overdueDays: 0, squadCost: cents(0), revenue: cents(100), losses3y: cents(0) };
const neutralCrowd = { homeReputation: 70, awayReputation: 60, fanMood: 50, form: 0, rivalry: false, priceFactor: 1 };

describe('receitas', () => {
  it('TV: parte fixa igual para todos e variável maior para quem termina acima', () => {
    const first = tvAnnual(rules, 1, 20);
    const last = tvAnnual(rules, 20, 20);
    expect(first).toBeGreaterThan(last);
    expect(last).toBeGreaterThanOrEqual(rules.tv.fixedPerClubCents);
    let pool = 0;
    for (let p = 1; p <= 20; p++) pool += tvAnnual(rules, p, 20) - rules.tv.fixedPerClubCents;
    expect(Math.abs(pool - rules.tv.variablePoolCents)).toBeLessThan(100);
  });

  it('premiação segue a tabela e não passa do fim dela', () => {
    expect(prizeFor(rules, 1)).toBe(rules.prizeByPositionCents[0]);
    expect(prizeFor(rules, 99)).toBe(rules.prizeByPositionCents.at(-1));
    expect(prizeFor(rules, 1)).toBeGreaterThan(prizeFor(rules, 10));
  });

  it('preço acima da referência espanta público; abaixo atrai, com limites', () => {
    expect(priceFactor(2000, 1000, 0.6)).toBeLessThan(1);
    expect(priceFactor(500, 1000, 0.6)).toBeGreaterThan(1);
    expect(priceFactor(1, 1_000_000, 2)).toBe(1.8);
    expect(priceFactor(1_000_000, 1, 2)).toBe(0.2);
  });

  it('procura do jogo: clássico, fase boa e torcida feliz enchem o estádio', () => {
    const base = crowdDemand(neutralCrowd);
    expect(crowdDemand({ ...neutralCrowd, rivalry: true })).toBeGreaterThan(base);
    expect(crowdDemand({ ...neutralCrowd, form: 1 })).toBeGreaterThan(base);
    expect(crowdDemand({ ...neutralCrowd, fanMood: 90 })).toBeGreaterThan(base);
    expect(crowdDemand({ ...neutralCrowd, priceFactor: 0.5 })).toBeLessThan(base);
    expect(crowdDemand({ ...neutralCrowd, homeReputation: 100, rivalry: true, form: 1, priceFactor: 1.8 })).toBe(1);
  });

  it('sócios: mensalidade cara reduz a meta, e o número anda aos poucos', () => {
    const cheap = targetMembers(rules, 2000, rules.membership.referenceCents / 2, 50);
    const pricey = targetMembers(rules, 2000, rules.membership.referenceCents * 2, 50);
    expect(cheap).toBeGreaterThan(pricey);
    expect(targetMembers(rules, 2000, rules.membership.referenceCents, 90)).toBeGreaterThan(targetMembers(rules, 2000, rules.membership.referenceCents, 10));
    expect(nextMembers(1000, 2000, 0.15)).toBe(1150);
    expect(nextMembers(1000, 0, 0.15)).toBe(850);
  });

  it('camisas: royalties sobre o preço, mais vendas com estrelas', () => {
    expect(merchIncome(1000, 6000, 10)).toBe(600_000);
    expect(starFactor(4.5)).toBeGreaterThan(starFactor(2));
    expect(starFactor(0)).toBe(0.7);
  });

  it('patrocínio cresce com a reputação; master vale mais que manga', () => {
    expect(sponsorValue(rules, 'master', 90)).toBeGreaterThan(sponsorValue(rules, 'master', 50));
    expect(sponsorValue(rules, 'master', 70)).toBeGreaterThan(sponsorValue(rules, 'sleeve', 70));
    expect(sponsorValue(rules, 'master', 70) % 1_000_000).toBe(0);
  });
});

describe('dívida e orçamento', () => {
  it('Price: parcela fixa paga principal e juros no prazo', () => {
    const principal = cents(100_000_000);
    const pay = amortizedPayment(principal, 1200, 12);
    let left: number = principal;
    for (let i = 0; i < 12; i++) left = left + monthlyInterest(cents(left), 1200) - pay;
    expect(Math.abs(left)).toBeLessThan(pay);
    expect(amortizedPayment(cents(1200), 0, 12)).toBe(100);
    expect(() => amortizedPayment(principal, 1000, 0)).toThrow();
  });

  it('juros sobem com a dívida e caem com o atributo de finanças; nunca abaixo de 4%', () => {
    expect(loanRateBp(rules, 1, 10)).toBeGreaterThan(loanRateBp(rules, 0, 10));
    expect(loanRateBp(rules, 0.5, 20)).toBeLessThan(loanRateBp(rules, 0.5, 5));
    expect(loanRateBp(rules, 0, 1000)).toBe(400);
    expect(advanceDiscountBp(rules, 1000)).toBe(200);
  });

  it('limite do banco: parte da receita menos o que já se deve', () => {
    const revenue = cents(1_000_000_000);
    expect(loanLimit(rules, revenue, cents(0))).toBe(revenue * rules.debt.maxRevenueShare);
    expect(loanLimit(rules, revenue, revenue)).toBe(0);
  });

  it('remanejar: semanas de salário equivalem ao orçamento de transferência', () => {
    expect(transferToWage(cents(5_000_000), 50)).toBe(100_000);
    expect(wageToTransfer(cents(100_000), 50)).toBe(5_000_000);
  });
});

describe('fair play', () => {
  it('Brasil: salários ou parcelas atrasados além da carência = punição', () => {
    const bra = regime('bra');
    expect(ffpStatus(bra, clean)).toBe('ok');
    expect(ffpStatus(bra, { ...clean, arrearsDays: 7 })).toBe('warning');
    expect(ffpStatus(bra, { ...clean, overdueDays: bra.overdueGraceDays + 1 })).toBe('breach');
    expect(ffpStatus(bra, { ...clean, arrearsDays: bra.arrearsGraceDays + 1 })).toBe('breach');
  });

  it('UEFA: custo do elenco sobre a receita', () => {
    const uefa = regime('uefa');
    expect(ffpStatus(uefa, { ...clean, squadCost: cents(50), revenue: cents(100) })).toBe('ok');
    expect(ffpStatus(uefa, { ...clean, squadCost: cents(68), revenue: cents(100) })).toBe('warning');
    expect(ffpStatus(uefa, { ...clean, squadCost: cents(80), revenue: cents(100) })).toBe('breach');
    expect(ffpStatus(uefa, { ...clean, squadCost: cents(1), revenue: cents(0) })).toBe('breach');
  });

  it('Inglaterra: prejuízo de três anos', () => {
    const eng = regime('eng');
    expect(ffpStatus(eng, clean)).toBe('ok');
    expect(ffpStatus(eng, { ...clean, losses3y: cents(eng.lossLimitCents * 0.9) })).toBe('warning');
    expect(ffpStatus(eng, { ...clean, losses3y: cents(eng.lossLimitCents + 1) })).toBe('breach');
  });
});
