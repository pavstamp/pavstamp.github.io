import { describe, expect, it } from 'vitest';
import {
  addDays,
  addMonths,
  daysInMonth,
  diffDays,
  fromIso,
  gameDate,
  isLeapYear,
  startOfMonth,
  toIso,
  toYmd,
  weekday,
} from './gameDate';

describe('GameDate', () => {
  it('começa em 1900-01-01 como dia 0', () => {
    expect(gameDate(1900, 1, 1)).toBe(0);
    expect(toIso(gameDate(1900, 1, 1))).toBe('1900-01-01');
  });

  it('ida e volta para todas as datas de 1990 a 2100', () => {
    let d = gameDate(1990, 1, 1);
    const end = gameDate(2100, 12, 31);
    let previous = toYmd(d);
    while (d < end) {
      d = addDays(d, 1);
      const ymd = toYmd(d);
      expect(gameDate(ymd.year, ymd.month, ymd.day)).toBe(d);
      const sameMonth = ymd.month === previous.month;
      if (sameMonth) expect(ymd.day).toBe(previous.day + 1);
      else expect(ymd.day).toBe(1);
      previous = ymd;
    }
  });

  it('anos bissextos seguem a regra gregoriana', () => {
    expect(isLeapYear(2024)).toBe(true);
    expect(isLeapYear(2027)).toBe(false);
    expect(isLeapYear(2100)).toBe(false);
    expect(isLeapYear(2000)).toBe(true);
    expect(daysInMonth(2028, 2)).toBe(29);
    expect(daysInMonth(2027, 2)).toBe(28);
    expect(() => gameDate(2027, 2, 29)).toThrow(RangeError);
    expect(() => gameDate(2027, 13, 1)).toThrow(RangeError);
  });

  it('dia da semana', () => {
    expect(weekday(gameDate(1900, 1, 1))).toBe(1); // segunda
    expect(weekday(gameDate(2027, 1, 2))).toBe(6); // sábado
    expect(weekday(gameDate(2026, 12, 11))).toBe(5); // sexta
  });

  it('diferença e soma de dias', () => {
    const a = gameDate(2027, 1, 2);
    const b = gameDate(2027, 3, 3);
    expect(diffDays(b, a)).toBe(60);
    expect(addDays(a, 60)).toBe(b);
    expect(toIso(addDays(gameDate(2027, 12, 31), 1))).toBe('2028-01-01');
  });

  it('soma de meses limita ao fim do mês', () => {
    expect(toIso(addMonths(gameDate(2027, 1, 31), 1))).toBe('2027-02-28');
    expect(toIso(addMonths(gameDate(2028, 1, 31), 1))).toBe('2028-02-29');
    expect(toIso(addMonths(gameDate(2027, 11, 15), 3))).toBe('2028-02-15');
    expect(toIso(addMonths(gameDate(2027, 3, 15), -3))).toBe('2026-12-15');
    expect(toIso(startOfMonth(gameDate(2027, 7, 19)))).toBe('2027-07-01');
  });

  it('ISO de ida e volta e erro em texto inválido', () => {
    expect(fromIso('2027-07-01')).toBe(gameDate(2027, 7, 1));
    expect(() => fromIso('2027-7-1')).toThrow(RangeError);
  });
});
