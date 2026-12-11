import { describe, expect, it } from 'vitest';
import { createI18n } from '../app/i18n';
import { gameDate, money } from '../engine';
import { formatDateLong, formatDateShort, formatMoney, formatPlayTime } from './format';

describe('formatação por idioma', () => {
  it('dinheiro em português e inglês (GDD 11.3)', async () => {
    const pt = await createI18n('pt-BR');
    const en = await createI18n('en');
    expect(formatMoney(money.millions(12.5), pt.t, 'pt-BR')).toBe('€ 12,5 mi');
    expect(formatMoney(money.millions(12.5), en.t, 'en')).toBe('€12.5m');
    expect(formatMoney(money.thousands(42), pt.t, 'pt-BR')).toBe('€ 42 mil');
    expect(formatMoney(money.thousands(42), en.t, 'en')).toBe('€42k');
    expect(formatMoney(money.euros(950), pt.t, 'pt-BR')).toBe('€ 950');
    expect(formatMoney(money.millions(-2.1), pt.t, 'pt-BR')).toBe('−€ 2,1 mi');
  });

  it('datas do jogo', async () => {
    const pt = await createI18n('pt-BR');
    const en = await createI18n('en');
    const d = gameDate(2027, 1, 18);
    expect(formatDateLong(d, pt.t)).toBe('Seg, 18 jan 2027');
    expect(formatDateLong(d, en.t)).toBe('Mon 18 Jan 2027');
    expect(formatDateShort(gameDate(2027, 1, 4), pt.t)).toBe('04/01');
  });

  it('tempo jogado', async () => {
    const pt = await createI18n('pt-BR');
    expect(formatPlayTime(3 * 3_600_000 + 12 * 60_000, pt.t)).toBe('3 h 12 min');
    expect(formatPlayTime(5 * 60_000, pt.t)).toBe('5 min');
  });
});
