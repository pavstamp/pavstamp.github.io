import { describe, expect, it } from 'vitest';
import { gameDate } from '../core/gameDate';
import { cents, millions, thousands } from '../core/money';
import { Rng } from '../core/rng';
import type { Bid, Terms } from '../state/world';
import { contractEndFor, horizonOf, installmentDates, releaseCost } from './contracts';
import {
  MAX_ROUNDS,
  effectiveFee,
  playerStance,
  respondToBid,
  respondToTerms,
  roundFee,
  roundWage,
  sellerStance,
  weeklyPackage,
  yearsRange,
} from './negotiation';
import { estimateRange, rangeWidth, scoutGrade } from './scouting';
import { windowStatus } from './windows';

const bid = (fee: number, extra: Partial<Bid> = {}): Bid => ({ fee: cents(fee), installments: 1, sellOnPct: 0, wageSharePct: 100, ...extra });
const terms = (wage: number, extra: Partial<Terms> = {}): Terms => ({ wageWeekly: cents(wage), signingBonus: cents(0), years: 3, releaseClause: null, ...extra });

const clubSide = (askFee: number, minFee: number, patience = 60) => ({
  kind: 'transfer' as const,
  sellerPatience: patience,
  clubRounds: 0,
  hidden: { askFee: cents(askFee), minFee: cents(minFee), minWageSharePct: 50 },
});

describe('janelas de transferência', () => {
  const tpl = { transferWindows: [{ from: '01-01', to: '03-07' }, { from: '07-01', to: '07-31' }] };

  it('abre em janeiro, fecha em março e reabre em julho', () => {
    expect(windowStatus(tpl, gameDate(2027, 1, 2))).toEqual({ open: true, closesOn: gameDate(2027, 3, 7), opensOn: null });
    expect(windowStatus(tpl, gameDate(2027, 3, 7)).open).toBe(true);
    expect(windowStatus(tpl, gameDate(2027, 3, 8))).toEqual({ open: false, closesOn: null, opensOn: gameDate(2027, 7, 1) });
    expect(windowStatus(tpl, gameDate(2027, 7, 15)).closesOn).toBe(gameDate(2027, 7, 31));
  });

  it('depois de julho aponta para a janela do ano seguinte', () => {
    expect(windowStatus(tpl, gameDate(2027, 9, 1)).opensOn).toBe(gameDate(2028, 1, 1));
  });

  it('sem janelas no modelo, nunca abre', () => {
    expect(windowStatus({ transferWindows: [] }, gameDate(2027, 1, 2))).toEqual({ open: false, closesOn: null, opensOn: null });
  });
});

describe('arredondamentos', () => {
  it('taxas em degraus de €5 mil e €25 mil; salários em €50 e €500', () => {
    expect(roundFee(thousands(123))).toBe(thousands(125));
    expect(roundFee(thousands(1_010))).toBe(thousands(1_000));
    expect(roundWage(cents(1_234_00))).toBe(cents(1_250_00));
    expect(roundWage(cents(12_340_00))).toBe(cents(12_500_00));
  });
});

describe('clube vendedor', () => {
  it('titular com contrato longo custa mais que reserva perto do fim do contrato', () => {
    const rng = new Rng([1, 2, 3, 4]);
    const starter = sellerStance({ value: millions(2), squadRank: 3, contractDaysLeft: 900, sellerBalance: millions(10) }, rng);
    const reserve = sellerStance({ value: millions(2), squadRank: 20, contractDaysLeft: 120, sellerBalance: millions(10) }, rng);
    expect(starter.askFee).toBe(roundFee(millions(2) * 1.35));
    expect(reserve.askFee).toBe(roundFee(millions(2) * 0.7));
    expect(starter.minFee).toBeLessThanOrEqual(starter.askFee);
    expect(starter.minFee).toBeGreaterThanOrEqual(roundFee(starter.askFee * 0.82));
  });

  it('aceita proposta no mínimo secreto ou acima', () => {
    const r = respondToBid(clubSide(1_000_000_00, 850_000_00), bid(850_000_00), null);
    expect(r.reaction).toBe('accepted');
  });

  it('contrapropõe entre o pedido e o mínimo, e desce a cada rodada', () => {
    const side = clubSide(1_000_000_00, 850_000_00);
    const r1 = respondToBid(side, bid(700_000_00), null);
    expect(r1.reaction).toBe('countered');
    expect(r1.counter!.fee).toBeGreaterThan(850_000_00);
    expect(r1.counter!.fee).toBeLessThan(1_000_000_00);
    const r2 = respondToBid({ ...side, clubRounds: r1.rounds, sellerPatience: r1.patience }, bid(750_000_00), null);
    expect(r2.reaction).toBe('countered');
    expect(r2.counter!.fee).toBeLessThan(r1.counter!.fee);
  });

  it(`encerra depois de ${MAX_ROUNDS} propostas abaixo do mínimo`, () => {
    let side = clubSide(1_000_000_00, 850_000_00, 100);
    let last;
    for (let i = 0; i < MAX_ROUNDS; i++) {
      last = respondToBid(side, bid(800_000_00), null);
      side = { ...side, clubRounds: last.rounds, sellerPatience: last.patience };
    }
    expect(last!.reaction).toBe('brokenOff');
  });

  it('proposta ofensiva irrita: gasta muita paciência e pode encerrar na hora', () => {
    const r = respondToBid(clubSide(1_000_000_00, 850_000_00, 40), bid(200_000_00), null);
    expect(r.insulted).toBe(true);
    expect(r.reaction).toBe('brokenOff');
  });

  it('parcelas descontam e revenda soma ao valor que o vendedor enxerga', () => {
    expect(effectiveFee(bid(1_000_000_00, { installments: 4 }))).toBeCloseTo(910_000_00);
    expect(effectiveFee(bid(1_000_000_00, { sellOnPct: 20 }))).toBeCloseTo(1_060_000_00);
  });

  it('cláusula de rescisão paga à vista obriga o clube a aceitar', () => {
    const r = respondToBid(clubSide(5_000_000_00, 4_500_000_00), bid(2_000_000_00), cents(2_000_000_00));
    expect(r.reaction).toBe('accepted');
  });

  it('empréstimo exige a parte mínima do salário', () => {
    const side = { ...clubSide(0, 0), kind: 'loan' as const, hidden: { askFee: cents(0), minFee: cents(0), minWageSharePct: 75 } };
    expect(respondToBid(side, bid(0, { wageSharePct: 50 }), null).reaction).toBe('countered');
    expect(respondToBid(side, bid(0, { wageSharePct: 75 }), null).reaction).toBe('accepted');
  });
});

describe('jogador', () => {
  const ctx = {
    ability: 120,
    age: 26,
    ambition: 10,
    loyalty: 10,
    morale: 60,
    buyerReputation: 60,
    currentReputation: 60,
    currentWage: cents(5_000_00),
    kind: 'transfer' as const,
  };

  it('pede mais para descer de clube e nunca menos que o salário atual', () => {
    const rng = () => new Rng([9, 9, 9, 9]);
    const same = playerStance(ctx, rng());
    const down = playerStance({ ...ctx, buyerReputation: 30 }, rng());
    expect(same.askWage).toBeGreaterThanOrEqual(roundWage(5_000_00 * 1.05));
    expect(down.askWage / down.minWage).toBeCloseTo(same.askWage / same.minWage, 1);
    expect(down.interest).toBeLessThan(same.interest);
  });

  it('duração aceita depende da idade', () => {
    expect(yearsRange(20)).toEqual([2, 5]);
    expect(yearsRange(30)).toEqual([1, 3]);
    expect(yearsRange(33)).toEqual([1, 2]);
  });

  const side = { playerPatience: 70, playerRounds: 0, hidden: { askWage: cents(10_000_00), minWage: cents(9_000_00), minYears: 1, maxYears: 3 } };

  it('aceita salário no mínimo dentro da duração aceita', () => {
    expect(respondToTerms(side, terms(9_000_00)).reaction).toBe('accepted');
  });

  it('luvas compensam salário um pouco menor, mas não abaixo do piso', () => {
    const withBonus = terms(8_000_00, { signingBonus: cents(8_000_00 * 52), years: 2 });
    expect(weeklyPackage(withBonus)).toBeGreaterThan(9_000_00);
    expect(respondToTerms(side, withBonus).reaction).toBe('accepted');
    const tooLow = terms(5_000_00, { signingBonus: cents(1_000_000_00), years: 2 });
    expect(respondToTerms(side, tooLow).reaction).not.toBe('accepted');
  });

  it('duração fora da faixa vira contraproposta com a duração corrigida', () => {
    const r = respondToTerms(side, terms(10_000_00, { years: 5 }));
    expect(r.reaction).toBe('countered');
    expect(r.counter!.years).toBe(3);
  });

  it('a contraproposta do jogador é aceitável por ele mesmo', () => {
    const r = respondToTerms(side, terms(7_000_00));
    expect(r.reaction).toBe('countered');
    expect(respondToTerms({ ...side, playerRounds: 0 }, r.counter!).reaction).toBe('accepted');
  });
});

describe('contratos', () => {
  it('contratos terminam em 31/12; no segundo semestre o ano corrente conta como meio', () => {
    expect(contractEndFor(gameDate(2027, 2, 10), 3)).toBe(gameDate(2029, 12, 31));
    expect(contractEndFor(gameDate(2027, 7, 10), 1)).toBe(gameDate(2028, 12, 31));
  });

  it('linha do tempo em 6, 12 e 24 meses', () => {
    const today = gameDate(2027, 1, 10);
    expect(horizonOf({ endDate: gameDate(2027, 6, 30) }, today)).toBe('sixMonths');
    expect(horizonOf({ endDate: gameDate(2027, 12, 31) }, today)).toBe('oneYear');
    expect(horizonOf({ endDate: gameDate(2028, 12, 31) }, today)).toBe('twoYears');
    expect(horizonOf({ endDate: gameDate(2030, 12, 31) }, today)).toBe('later');
    expect(horizonOf(null, today)).toBe('expiring');
  });

  it('rescisão custa metade dos salários restantes', () => {
    const cost = releaseCost({ endDate: gameDate(2027, 1, 29), wageWeekly: cents(1_000_00) }, gameDate(2027, 1, 1));
    expect(cost).toBe(cents(2_000_00));
  });

  it('parcelas: a primeira hoje e as outras a cada seis meses', () => {
    expect(installmentDates(gameDate(2027, 2, 10), 3)).toEqual([gameDate(2027, 2, 10), gameDate(2027, 8, 10), gameDate(2028, 2, 10)]);
  });
});

describe('scouting', () => {
  it('a faixa sempre contém o valor real e estreita com o conhecimento', () => {
    for (const k of [0, 30, 60, 100]) {
      const w = rangeWidth(k);
      for (let v = 1; v <= 20; v++) {
        const [lo, hi] = estimateRange(v, w, `p1:${v}:${k}`);
        expect(lo).toBeLessThanOrEqual(v);
        expect(hi).toBeGreaterThanOrEqual(v);
        expect(lo).toBeGreaterThanOrEqual(1);
        expect(hi).toBeLessThanOrEqual(20);
        expect(hi - lo).toBe(w);
      }
    }
    expect(rangeWidth(0)).toBeGreaterThan(rangeWidth(60));
    expect(estimateRange(14, 0, 'x')).toEqual([14, 14]);
  });

  it('nota A a E comparando com o 11º do elenco', () => {
    expect(scoutGrade(130, 110)).toBe('A');
    expect(scoutGrade(116, 110)).toBe('B');
    expect(scoutGrade(110, 110)).toBe('C');
    expect(scoutGrade(100, 110)).toBe('D');
    expect(scoutGrade(80, 110)).toBe('E');
  });
});
