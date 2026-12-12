import type { TFunction } from 'i18next';
import { toYmd, weekday, type Cents, type GameDate } from '../engine';

/**
 * Formatação de números e datas pelo idioma (GDD 11.3):
 * € 12,5 mi em português, €12.5m em inglês. Moldes de texto vêm do i18n.
 */
const MINUS = '−';

function numberFormat(locale: string, fractionDigits: number): Intl.NumberFormat {
  return new Intl.NumberFormat(locale, { minimumFractionDigits: fractionDigits, maximumFractionDigits: fractionDigits });
}

export function formatMoney(value: Cents, t: TFunction, locale: string): string {
  const euros = Math.abs(value) / 100;
  let text: string;
  if (euros >= 1_000_000) {
    text = t('format.moneyMillions', { value: numberFormat(locale, 1).format(euros / 1_000_000) });
  } else if (euros >= 1_000) {
    text = t('format.moneyThousands', { value: numberFormat(locale, 0).format(Math.round(euros / 1_000)) });
  } else {
    text = t('format.moneyUnits', { value: numberFormat(locale, 0).format(Math.round(euros)) });
  }
  return value < 0 ? `${MINUS}${text}` : text;
}

function lists(t: TFunction): { weekdays: string[]; months: string[] } {
  return {
    weekdays: t('format.weekdaysShort', { returnObjects: true }) as unknown as string[],
    months: t('format.monthsShort', { returnObjects: true }) as unknown as string[],
  };
}

export function formatDateLong(date: GameDate, t: TFunction): string {
  const { year, month, day } = toYmd(date);
  const { weekdays, months } = lists(t);
  return t('format.dateLong', { weekday: weekdays[weekday(date)], day, month: months[month - 1], year });
}

export function formatDateMedium(date: GameDate, t: TFunction): string {
  const { year, month, day } = toYmd(date);
  return t('format.dateMedium', { day, month: lists(t).months[month - 1], year });
}

export function formatDateShort(date: GameDate, t: TFunction): string {
  const { month, day } = toYmd(date);
  return t('format.dateShort', { dd: String(day).padStart(2, '0'), mm: String(month).padStart(2, '0') });
}

/** Tempo real jogado (ms) → "3 h 12 min". */
export function formatPlayTime(ms: number, t: TFunction): string {
  const totalMinutes = Math.floor(ms / 60_000);
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return h > 0 ? t('format.duration', { h, m }) : t('format.durationMinutes', { m });
}

/** Carimbo real (lista de saves): data e hora curtas do idioma. */
export function formatTimestamp(epochMs: number, locale: string): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeStyle: 'short' }).format(epochMs);
}

/** Temporada como aparece no jogo: 2027 no Brasil, 2027/28 na Europa. */
export function seasonLabel(season: number, crossesYear: boolean): string {
  return crossesYear ? `${season}/${String((season + 1) % 100).padStart(2, '0')}` : String(season);
}
