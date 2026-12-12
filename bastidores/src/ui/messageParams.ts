import type { TFunction } from 'i18next';
import type { GameDate, MessageParams } from '../engine';
import { formatDateShort, formatMoney } from './format';

/**
 * Parâmetros de mensagens do motor viram texto do idioma:
 * datas e valores formatados, chaves traduzidas, números e nomes como vieram.
 */
export function messageParams(params: MessageParams, t: TFunction, locale: string): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  for (const [name, value] of Object.entries(params)) {
    if (typeof value === 'string' || typeof value === 'number') out[name] = value;
    else if ('date' in value) out[name] = formatDateShort(value.date as GameDate, t);
    else if ('money' in value) out[name] = formatMoney(value.money, t, locale);
    else out[name] = t(value.key);
  }
  return out;
}
