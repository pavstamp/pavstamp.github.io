import type { GameDate } from '../core/gameDate';
import { RELATION_KEYS, type CareerState, type MessageParams, type PeopleState, type RelationKey } from '../state/world';

/**
 * Relações do diretor (GDD 7.6): valor de 0 a 100 no motor, cada mudança
 * com motivo registrado, e uma foto por semana para a linha do tempo.
 */
export const NEUTRAL = 50;
export const LOG_LIMIT = 150;
export const WEEKLY_POINTS = 8;
/** Abaixo disto o presidente chama o diretor para conversar. */
export const PRESIDENT_WARNING = 25;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Faixa de 0 (hostil) a 4 (aliado). */
export function band(value: number): 0 | 1 | 2 | 3 | 4 {
  return Math.min(4, Math.max(0, Math.floor(value / 20))) as 0 | 1 | 2 | 3 | 4;
}

/** Multiplicador das reações pela habilidade do diretor (atributo 1 a 20; 10 = 1). */
export function skillFactor(attribute: number): number {
  return 0.75 + attribute / 40;
}

/** Ganhos crescem e perdas encolhem com o atributo do diretor. */
export function scaled(delta: number, attribute: number): number {
  const f = skillFactor(attribute);
  return Math.round(delta >= 0 ? delta * f : delta * (2 - f));
}

export function shift(
  career: CareerState,
  people: PeopleState,
  date: GameDate,
  key: RelationKey,
  delta: number,
  reason: string,
  params: MessageParams = {},
): number {
  const before = career.relations[key];
  const after = clamp(Math.round(before + delta), 0, 100);
  career.relations[key] = after;
  const applied = after - before;
  if (applied !== 0) {
    people.relationLog.push({ date, key, delta: applied, reason, params });
    if (people.relationLog.length > LOG_LIMIT) people.relationLog.splice(0, people.relationLog.length - LOG_LIMIT);
  }
  return applied;
}

export function snapshotWeek(career: CareerState, people: PeopleState, date: GameDate): void {
  people.weekly.push({ date, values: Object.fromEntries(RELATION_KEYS.map((k) => [k, career.relations[k]])) });
  if (people.weekly.length > WEEKLY_POINTS) people.weekly.splice(0, people.weekly.length - WEEKLY_POINTS);
}

/** Meta de posição na liga para cada expectativa da diretoria. */
export function goalPosition(expectation: 'title' | 'continental' | 'topHalf' | 'midTable' | 'survival', teams: number, relegation: number): number {
  switch (expectation) {
    case 'title':
      return 1;
    case 'continental':
      return Math.max(2, Math.round(teams * 0.3));
    case 'topHalf':
      return Math.round(teams / 2);
    case 'midTable':
      return Math.round(teams * 0.7);
    case 'survival':
      return Math.max(1, teams - relegation);
  }
}
