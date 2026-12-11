import { addDays, gameDate, weekday, type GameDate } from '../core/gameDate';
import type { CalendarTemplate } from '../data/schemas';

/** Uma data-base de rodada: fim de semana (sáb/dom) ou meio de semana (qua). */
export interface RoundSlot {
  readonly kind: 'weekend' | 'midweek';
  /** Sábado (fim de semana) ou quarta (meio de semana). */
  readonly date: GameDate;
}

export function firstSaturdayOnOrAfter(date: GameDate): GameDate {
  const wd = weekday(date);
  return addDays(date, (6 - wd + 7) % 7);
}

/**
 * Gera as datas de N rodadas a partir do modelo: uma por fim de semana,
 * mais rodadas de meio de semana nas semanas indicadas, pulando pausas.
 */
export function roundSlots(template: CalendarTemplate, year: number, rounds: number): RoundSlot[] {
  const [mm, dd] = template.firstRoundOnOrAfter.split('-').map(Number) as [number, number];
  const start = firstSaturdayOnOrAfter(gameDate(year, mm, dd));
  const breaks = new Set(template.breakWeeks);
  const midweek = new Set(template.midweekRoundWeeks);
  const slots: RoundSlot[] = [];
  for (let week = 0; slots.length < rounds; week++) {
    if (week > 200) throw new Error('calendar template cannot fit the rounds');
    const saturday = addDays(start, week * 7);
    if (!breaks.has(week)) slots.push({ kind: 'weekend', date: saturday });
    if (midweek.has(week) && slots.length < rounds) slots.push({ kind: 'midweek', date: addDays(saturday, 4) });
  }
  return slots;
}

/** Dia de cada jogo da rodada: metade sábado/metade domingo, ou todos na quarta. */
export function matchDate(slot: RoundSlot, indexInRound: number): GameDate {
  if (slot.kind === 'midweek') return slot.date;
  return indexInRound % 2 === 0 ? slot.date : addDays(slot.date, 1);
}
