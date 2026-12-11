/**
 * GameDate: data do jogo como número inteiro de dias desde 1900-01-01 (dia 0).
 * Nunca usa o relógio do computador nem o objeto Date: toda a aritmética é
 * feita no calendário gregoriano proléptico (algoritmo "days from civil").
 */
export type GameDate = number & { readonly __brand: 'GameDate' };

export interface Ymd {
  readonly year: number;
  /** 1 a 12 */
  readonly month: number;
  /** 1 a 31 */
  readonly day: number;
}

/** 0 = domingo … 6 = sábado */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

const EPOCH_OFFSET = daysFromCivil(1900, 1, 1);

function daysFromCivil(y: number, m: number, d: number): number {
  const yy = m <= 2 ? y - 1 : y;
  const era = Math.floor(yy / 400);
  const yoe = yy - era * 400;
  const mp = (m + 9) % 12;
  const doy = Math.floor((153 * mp + 2) / 5) + d - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

function civilFromDays(z0: number): Ymd {
  const z = z0 + 719468;
  const era = Math.floor(z / 146097);
  const doe = z - era * 146097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const day = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const month = mp < 10 ? mp + 3 : mp - 9;
  const year = yoe + era * 400 + (month <= 2 ? 1 : 0);
  return { year, month, day };
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonth(year: number, month: number): number {
  const table = [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const value = table[month - 1];
  if (value === undefined) throw new RangeError(`invalid month ${month}`);
  return value;
}

export function isValidYmd(year: number, month: number, day: number): boolean {
  return (
    Number.isInteger(year) &&
    Number.isInteger(month) &&
    Number.isInteger(day) &&
    month >= 1 &&
    month <= 12 &&
    day >= 1 &&
    day <= daysInMonth(year, month)
  );
}

export function gameDate(year: number, month: number, day: number): GameDate {
  if (!isValidYmd(year, month, day)) throw new RangeError(`invalid date ${year}-${month}-${day}`);
  return (daysFromCivil(year, month, day) - EPOCH_OFFSET) as GameDate;
}

export function toYmd(date: GameDate): Ymd {
  return civilFromDays(date + EPOCH_OFFSET);
}

export function addDays(date: GameDate, days: number): GameDate {
  if (!Number.isInteger(days)) throw new RangeError('days must be an integer');
  return (date + days) as GameDate;
}

export function diffDays(later: GameDate, earlier: GameDate): number {
  return later - earlier;
}

export function compareDates(a: GameDate, b: GameDate): number {
  return a - b;
}

export function weekday(date: GameDate): Weekday {
  // 1900-01-01 foi uma segunda-feira (1).
  return ((((date + 1) % 7) + 7) % 7) as Weekday;
}

/** Soma meses mantendo o dia, limitado ao último dia do mês de destino. */
export function addMonths(date: GameDate, months: number): GameDate {
  const { year, month, day } = toYmd(date);
  const total = year * 12 + (month - 1) + months;
  const y = Math.floor(total / 12);
  const m = (total % 12) + 1;
  return gameDate(y, m, Math.min(day, daysInMonth(y, m)));
}

export function startOfMonth(date: GameDate): GameDate {
  const { year, month } = toYmd(date);
  return gameDate(year, month, 1);
}

/** Formato ISO (AAAA-MM-DD), usado em saves e depuração, nunca na interface. */
export function toIso(date: GameDate): string {
  const { year, month, day } = toYmd(date);
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function fromIso(iso: string): GameDate {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) throw new RangeError(`invalid ISO date ${iso}`);
  return gameDate(Number(match[1]), Number(match[2]), Number(match[3]));
}

export function isGameDate(value: unknown): value is GameDate {
  return typeof value === 'number' && Number.isInteger(value);
}
