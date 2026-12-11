import { gameDate, toYmd, type GameDate } from '../core/gameDate';
import { cents, type Cents } from '../core/money';
import type { Contract } from '../state/world';

/**
 * Regras de contrato (GDD 5.2). Contratos terminam sempre em 31/12: um
 * contrato de N anos assinado no primeiro semestre vai até o fim do ano
 * N-1 seguinte; no segundo semestre, conta o ano corrente como meio ano.
 */
export const PRECONTRACT_DAYS = 183;
export const RENEWAL_COOLDOWN_DAYS = 30;
/** Rescisão: o clube paga esta fração dos salários restantes. */
export const RELEASE_COMPENSATION = 0.5;
export const MAX_SQUAD = 30;
export const MIN_SQUAD = 22;

export function contractEndFor(today: GameDate, years: number): GameDate {
  const { year, month } = toYmd(today);
  return gameDate(month >= 7 ? year + years : year + years - 1, 12, 31);
}

export function daysLeft(contract: Pick<Contract, 'endDate'> | null, today: GameDate): number {
  return contract ? Math.max(0, contract.endDate - today) : 0;
}

/** Faixa da linha do tempo (GDD 5.2): vence em até 6, 12 ou 24 meses. */
export type ContractHorizon = 'expiring' | 'sixMonths' | 'oneYear' | 'twoYears' | 'later';

export function horizonOf(contract: Pick<Contract, 'endDate'> | null, today: GameDate): ContractHorizon {
  if (!contract) return 'expiring';
  const d = contract.endDate - today;
  if (d < 0) return 'expiring';
  if (d <= PRECONTRACT_DAYS) return 'sixMonths';
  if (d <= 366) return 'oneYear';
  if (d <= 731) return 'twoYears';
  return 'later';
}

/** Multa para rescindir: metade dos salários até o fim do contrato. */
export function releaseCost(contract: Pick<Contract, 'endDate' | 'wageWeekly'>, today: GameDate): Cents {
  const weeks = Math.ceil(daysLeft(contract, today) / 7);
  return cents(Math.round(weeks * contract.wageWeekly * RELEASE_COMPENSATION));
}

/** Datas de cada parcela: a primeira hoje, as outras a cada seis meses. */
export function installmentDates(today: GameDate, count: number): GameDate[] {
  const { year, month, day } = toYmd(today);
  return Array.from({ length: count }, (_, i) => {
    const total = year * 12 + (month - 1) + i * 6;
    const y = Math.floor(total / 12);
    const m = (total % 12) + 1;
    return gameDate(y, m, Math.min(day, 28));
  }).map((d, i) => (i === 0 ? today : d));
}
