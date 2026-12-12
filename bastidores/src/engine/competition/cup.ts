import { addDays, gameDate, type GameDate } from '../core/gameDate';
import type { Rng } from '../core/rng';
import { firstSaturdayOnOrAfter } from '../calendar/seasonCalendar';
import type { CalendarTemplate } from '../data/schemas';
import type { Competition, Fixture } from '../state/world';

/**
 * Copas nacionais em mata-mata (GDD 4.2), formato simplificado: jogo único,
 * pênaltis no empate, chave do tamanho da próxima potência de dois com folga
 * (bye) na primeira fase para os clubes de maior reputação. Cada fase é
 * sorteada quando a anterior termina.
 */

/** Menor potência de dois que comporta os inscritos. */
export function bracketSize(entrants: number): number {
  let size = 2;
  while (size < entrants) size *= 2;
  return size;
}

export function cupRounds(entrants: number): number {
  return Math.log2(bracketSize(entrants));
}

/** Clubes ainda vivos no início da fase (64, 32… 2 = final). */
export function teamsInRound(entrants: number, round: number): number {
  return bracketSize(entrants) / 2 ** (round - 1);
}

/** Nome da fase pelo número de clubes vivos, chave de i18n em `cup.round.*`. */
export function roundKey(entrants: number, round: number): string {
  const alive = teamsInRound(entrants, round);
  if (alive === 2) return 'final';
  if (alive === 4) return 'semi';
  if (alive === 8) return 'quarter';
  return `last${alive}`;
}

/** Quem tem folga na primeira fase: os de maior reputação. */
export function byesFor(entrantIds: readonly string[], reputation: (id: string) => number): string[] {
  const byes = bracketSize(entrantIds.length) - entrantIds.length;
  return [...entrantIds].sort((a, b) => reputation(b) - reputation(a) || (a < b ? -1 : 1)).slice(0, byes);
}

/**
 * Data de cada fase: quarta-feira da semana indicada no modelo, empurrada uma
 * semana enquanto algum inscrito jogar na véspera, no dia ou no dia seguinte.
 */
export function cupRoundDates(template: CalendarTemplate, season: number, rounds: number, busy: (date: GameDate) => boolean): GameDate[] {
  const [mm, dd] = template.firstRoundOnOrAfter.split('-').map(Number) as [number, number];
  const start = firstSaturdayOnOrAfter(gameDate(season, mm, dd));
  const weeks = template.roundWeeks;
  if (weeks.length < rounds) throw new Error(`${template.id}: faltam semanas para ${rounds} fases`);
  const dates: GameDate[] = [];
  for (let r = 0; r < rounds; r++) {
    let d = addDays(start, (weeks[r] as number) * 7 + 4);
    const prev = dates[r - 1];
    if (prev !== undefined && d < prev + 7) d = addDays(prev, 7);
    for (let guard = 0; guard < 20 && (busy(addDays(d, -1)) || busy(d) || busy(addDays(d, 1))); guard++) d = addDays(d, 7);
    dates.push(d);
  }
  return dates;
}

/** Vencedor de um jogo de copa já disputado (pênaltis no empate). */
export function winnerOf(f: Fixture): string | null {
  if (!f.score) return null;
  const [h, a] = f.score;
  if (h !== a) return h > a ? f.homeId : f.awayId;
  if (!f.penalties) return null;
  return f.penalties[0] > f.penalties[1] ? f.homeId : f.awayId;
}

/** Disputa de pênaltis: cinco cobranças para cada lado e depois alternadas. */
export function shootout(rng: Rng, homeSkill = 0.75, awaySkill = 0.75): [number, number] {
  let h = 0;
  let a = 0;
  for (let k = 0; k < 5; k++) {
    if (rng.chance(homeSkill)) h++;
    if (rng.chance(awaySkill)) a++;
  }
  for (let guard = 0; h === a && guard < 30; guard++) {
    const hs = rng.chance(homeSkill);
    const as = rng.chance(awaySkill);
    if (hs) h++;
    if (as) a++;
  }
  if (h === a) h++;
  return [h, a];
}

function pairUp(rng: Rng, comp: Competition, round: number, ids: readonly string[], date: GameDate): Fixture[] {
  const order = rng.shuffle(ids);
  const out: Fixture[] = [];
  for (let i = 0; i + 1 < order.length; i += 2) {
    out.push({
      id: `${comp.id}-${comp.season}-r${round}-${i / 2 + 1}`,
      competitionId: comp.id,
      round,
      date,
      homeId: order[i] as string,
      awayId: order[i + 1] as string,
      score: null,
      penalties: null,
    });
  }
  return out;
}

/** Primeira fase: todos menos os que têm folga. */
export function drawFirstRound(rng: Rng, comp: Competition): Fixture[] {
  const byes = new Set(comp.byes ?? []);
  const date = comp.roundDates?.[0];
  if (date === undefined) throw new Error(`${comp.id}: sem datas`);
  return pairUp(rng, comp, 1, comp.clubIds.filter((id) => !byes.has(id)), date);
}

/**
 * Sorteia a fase seguinte se a atual acabou. Devolve os jogos novos (ou nada).
 * Uma fase cuja data já passou vai para o dia seguinte.
 */
export function advanceCup(rng: Rng, comp: Competition, fixtures: readonly Fixture[], today: GameDate): Fixture[] {
  const mine = fixtures.filter((f) => f.competitionId === comp.id);
  if (mine.length === 0) return [];
  const round = Math.max(...mine.map((f) => f.round));
  if (round >= comp.rounds) return [];
  const current = mine.filter((f) => f.round === round);
  if (current.some((f) => !f.score)) return [];
  const winners = current.map(winnerOf).filter((id): id is string => id !== null);
  const alive = round === 1 ? [...(comp.byes ?? []), ...winners] : winners;
  const planned = comp.roundDates?.[round] ?? addDays(today, 7);
  return pairUp(rng, comp, round + 1, alive, planned > today ? planned : addDays(today, 1));
}

/** Campeão, se a final já foi jogada. */
export function cupChampion(comp: Competition, fixtures: readonly Fixture[]): string | null {
  const final = fixtures.find((f) => f.competitionId === comp.id && f.round === comp.rounds);
  return final ? winnerOf(final) : null;
}
