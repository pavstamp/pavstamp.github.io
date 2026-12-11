import { gameDate, toYmd, type GameDate } from '../core/gameDate';
import type { CalendarTemplate } from '../data/schemas';

/**
 * Janelas de transferência (GDD 4.3). Fora da janela só se contratam
 * jogadores livres e pré-contratos; renovações valem o ano todo.
 */
export interface WindowRange {
  readonly from: GameDate;
  readonly to: GameDate;
}

export interface WindowStatus {
  readonly open: boolean;
  /** Último dia da janela aberta. */
  readonly closesOn: GameDate | null;
  /** Primeiro dia da próxima janela, quando fechada. */
  readonly opensOn: GameDate | null;
}

function parse(year: number, mmdd: string): GameDate {
  const [m, d] = mmdd.split('-').map(Number) as [number, number];
  return gameDate(year, m, d);
}

export function windowsFor(template: Pick<CalendarTemplate, 'transferWindows'>, year: number): WindowRange[] {
  return template.transferWindows
    .map((w) => ({ from: parse(year, w.from), to: parse(year, w.to) }))
    .sort((a, b) => a.from - b.from);
}

export function windowStatus(template: Pick<CalendarTemplate, 'transferWindows'>, date: GameDate): WindowStatus {
  const { year } = toYmd(date);
  const ranges = [...windowsFor(template, year), ...windowsFor(template, year + 1)];
  const current = ranges.find((r) => date >= r.from && date <= r.to);
  if (current) return { open: true, closesOn: current.to, opensOn: null };
  const next = ranges.find((r) => r.from > date);
  return { open: false, closesOn: null, opensOn: next?.from ?? null };
}

export function isWindowOpen(template: Pick<CalendarTemplate, 'transferWindows'>, date: GameDate): boolean {
  return windowStatus(template, date).open;
}
