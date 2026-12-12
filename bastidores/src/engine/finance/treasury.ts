import { toYmd, type GameDate } from '../core/gameDate';
import { add, cents, sub, type Cents } from '../core/money';
import type { ExpenseKind, IncomeKind, LedgerMonth, WorldState } from '../state/world';

/** Meses guardados no livro-caixa de cada clube. */
export const LEDGER_MONTHS = 24;

export function monthKey(date: GameDate): number {
  const { year, month } = toYmd(date);
  return year * 100 + month;
}

/**
 * Tesouraria: único caminho por onde o dinheiro entra e sai dos clubes.
 * Todo movimento muda o caixa e fica registrado no livro do mês (GDD 6.6).
 */
export class Treasury {
  constructor(private readonly host: { readonly world: WorldState }) {}

  credit(clubId: string, kind: IncomeKind, amount: Cents): void {
    if (amount === 0) return;
    const club = this.host.world.clubs[clubId];
    if (!club) return;
    club.finances.balance = add(club.finances.balance, amount);
    this.book(clubId, 'income', kind, amount);
  }

  debit(clubId: string, kind: ExpenseKind, amount: Cents): void {
    if (amount === 0) return;
    const club = this.host.world.clubs[clubId];
    if (!club) return;
    club.finances.balance = sub(club.finances.balance, amount);
    this.book(clubId, 'expense', kind, amount);
  }

  /** Pagamento entre clubes (taxas, parcelas, multas de técnico). */
  move(fromId: string, toId: string, amount: Cents, expense: ExpenseKind = 'transfers', income: IncomeKind = 'transfers'): void {
    this.debit(fromId, expense, amount);
    this.credit(toId, income, amount);
  }

  private book(clubId: string, side: 'income' | 'expense', kind: string, amount: Cents): void {
    const f = this.host.world.finance?.clubs[clubId];
    if (!f) return;
    const key = monthKey(this.host.world.date);
    let month: LedgerMonth | undefined = f.ledger[f.ledger.length - 1];
    if (!month || month.month !== key) {
      month = { month: key, income: {}, expense: {} };
      f.ledger.push(month);
      if (f.ledger.length > LEDGER_MONTHS) f.ledger.splice(0, f.ledger.length - LEDGER_MONTHS);
    }
    const bucket = month[side];
    bucket[kind] = cents((bucket[kind] ?? 0) + amount);
  }
}
