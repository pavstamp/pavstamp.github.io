import type { Rng } from '../core/rng';
import { NAME_POOLS, PRESS_OUTLETS } from '../data/names';
import type { Journalist } from '../state/world';

/**
 * Imprensa e redes (GDD 7.3): jornalistas com credibilidade, rumores que
 * podem ser falsos, vazamentos de negociação e o anúncio "Here we go".
 */
export const NEWS_LIMIT = 120;
export const FEED_LIMIT = 160;
/** Chance semanal de uma negociação vazar, antes da comunicação do diretor. */
export const LEAK_CHANCE = 0.14;
/** Vazamento: o vendedor sobe o preço. */
export const LEAK_PRICE_BUMP = 1.05;
export const RUMOR_CHANCE = 0.55;
/** Dias depois da chegada em que ainda dá para anunciar a contratação. */
export const ANNOUNCE_DAYS = 21;
/** Receita de marketing por curtida do anúncio (centavos). */
export const CENTS_PER_LIKE = 40;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export function generateJournalists(rng: Rng, nation: string, nextId: () => string): Journalist[] {
  const outlets = PRESS_OUTLETS[nation] ?? PRESS_OUTLETS['BRA']!;
  const pool = NAME_POOLS[nation] ?? NAME_POOLS['BRA']!;
  return outlets.map((outlet) => ({
    id: nextId(),
    firstName: rng.pick(pool.first),
    lastName: rng.pick(pool.last),
    outlet,
    credibility: rng.int(5, 19),
    tone: rng.weighted([['friendly', 3], ['neutral', 5], ['critical', 3]] as const),
  }));
}

/** Chance de vazar na semana: boa comunicação do diretor segura a informação. */
export function leakChance(communication: number): number {
  return clamp(LEAK_CHANCE * (1.3 - communication / 40), 0.03, 0.25);
}

/** Um jornalista com pouca credibilidade publica rumor falso com mais facilidade. */
export function publishesFalseRumor(rng: Rng, j: Journalist): boolean {
  return rng.chance(clamp(0.9 - j.credibility / 22, 0.05, 0.85));
}

/** Curtidas de um anúncio: tamanho da torcida, nível do reforço e reputação pública. */
export function announcementLikes(rng: Rng, fanBaseThousands: number, ability: number, publicRep: number): number {
  return Math.max(50, Math.round(fanBaseThousands * (ability / 100) * (0.5 + publicRep / 100) * rng.range(8, 12)));
}

/** Reputação pública inicial pela comunicação do diretor. */
export function initialPublicRep(communication: number): number {
  return clamp(40 + (communication - 10) * 2, 10, 80);
}
