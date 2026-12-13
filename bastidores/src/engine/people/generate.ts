import { addDays, fromIso, gameDate, isLeapYear, toYmd, type GameDate } from '../core/gameDate';
import type { Rng } from '../core/rng';
import { ATTRIBUTE_KEYS, FORMATIONS, type Attributes, type Formation, type Position, type SquadPlayerFile } from '../data/schemas';
import { BRA_SQUAD_NATIONALITIES, NAME_POOLS, SQUAD_NATIONALITIES, personOrigin } from '../data/names';
import type { Coach, Player } from '../state/world';
import { cents } from '../core/money';
import { ROLE_WEIGHTS, ageOn, computeAbility, roleRating } from './ability';
import { expectedWeeklyWage, marketValue } from '../market/valuation';
import { coachTraits } from './coaches';

/** Composição de um elenco gerado: 26 jogadores. */
export const SQUAD_TEMPLATE: readonly (readonly [Position, number])[] = [
  ['GK', 3],
  ['RB', 2],
  ['CB', 4],
  ['LB', 2],
  ['DM', 2],
  ['CM', 4],
  ['AM', 2],
  ['RW', 2],
  ['LW', 2],
  ['ST', 3],
];

/** Posições secundárias comuns, por posição de origem. */
const SECONDARY: Readonly<Record<Position, readonly Position[]>> = {
  GK: [],
  CB: ['DM', 'RB', 'LB'],
  RB: ['RW', 'CB', 'LB'],
  LB: ['LW', 'CB', 'RB'],
  DM: ['CM', 'CB'],
  CM: ['DM', 'AM'],
  AM: ['CM', 'LW', 'RW'],
  RW: ['LW', 'AM', 'ST'],
  LW: ['RW', 'AM', 'ST'],
  ST: ['AM', 'RW', 'LW'],
};

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Atributos coerentes com a posição e com a nota-alvo (1 a 20). */
export function generateAttributes(rng: Rng, role: Position, target: number): Attributes {
  const weights = ROLE_WEIGHTS[role];
  const raw = {} as Record<(typeof ATTRIBUTE_KEYS)[number], number>;
  for (const key of ATTRIBUTE_KEYS) {
    const w = weights[key] ?? 0;
    const gkOnly = key === 'handling' || key === 'reflexes';
    const offset = gkOnly && role !== 'GK' ? -9 : w >= 4 ? 1.5 : w >= 2 ? 0.5 : w > 0 ? -0.5 : -3;
    raw[key] = target + offset + rng.normal(0, 1.6);
  }
  // Ajuste fino: desloca tudo para a nota da função bater com o alvo.
  for (let i = 0; i < 3; i++) {
    const current = roleRating(roundAll(raw), role);
    const delta = target - current;
    for (const key of ATTRIBUTE_KEYS) raw[key] = (raw[key] ?? 0) + delta;
  }
  return roundAll(raw);
}

function roundAll(raw: Record<string, number>): Attributes {
  const out = {} as Record<string, number>;
  for (const key of ATTRIBUTE_KEYS) out[key] = clamp(Math.round(raw[key] ?? 1), 1, 20);
  return out as Attributes;
}

export interface PlayerGenContext {
  readonly rng: Rng;
  readonly today: GameDate;
  readonly clubId: string | null;
  readonly clubReputation: number;
  readonly nextId: () => string;
  /** País da liga do clube (nacionalidades e nomes); sem ele, o Brasil. */
  readonly nation?: string | undefined;
  /** Idade fixa (jovens da virada de temporada); sem ela, sorteada. */
  readonly age?: number | undefined;
}

/** Fim de contrato: 31/12 de um ano entre o atual e +4. */
function contractEnd(rng: Rng, today: GameDate, age: number, nation?: string): GameDate {
  const maxYears = age >= 32 ? 1 : age >= 29 ? 3 : 4;
  const years = rng.int(0, maxYears);
  // Na Europa os contratos vencem em 30 de junho, no fim da temporada.
  if (nation && nation !== 'BRA') return gameDate(toYmd(today).year + years + 1, 6, 30);
  return gameDate(toYmd(today).year + years, 12, 31);
}

function pickAge(rng: Rng): number {
  // Triangular entre 17 e 35, moda 26.
  const u = rng.next();
  const a = 17;
  const b = 35;
  const c = 26;
  const f = (c - a) / (b - a);
  const x = u < f ? a + Math.sqrt(u * (b - a) * (c - a)) : b - Math.sqrt((1 - u) * (b - a) * (b - c));
  return Math.round(x);
}

export function generatePlayer(ctx: PlayerGenContext, role: Position): Player {
  const { rng, today } = ctx;
  const nationality = rng.weighted(SQUAD_NATIONALITIES[ctx.nation ?? 'BRA'] ?? BRA_SQUAD_NATIONALITIES);
  const pool = NAME_POOLS[nationality] ?? NAME_POOLS['BRA']!;
  const age = ctx.age ?? pickAge(rng);
  const birthDate = addDays(today, -(age * 365 + rng.int(0, 364)));

  // Habilidade-alvo pela reputação do clube; jovens começam mais baixos.
  const clubMean = 72 + ctx.clubReputation * 0.85;
  const ageDrag = age < 21 ? (21 - age) * 7 : age > 31 ? (age - 31) * 4 : 0;
  const targetAbility = clamp(rng.normal(clubMean - ageDrag, 11), 45, 185);
  const attributes = generateAttributes(rng, role, targetAbility / 10);

  const secondary = SECONDARY[role].filter(() => rng.chance(0.35)).slice(0, 2);
  const positions: Position[] = [role, ...secondary];
  const ability = computeAbility({ attributes, positions });
  const growth = age <= 23 ? (24 - age) * rng.range(3, 7) : age <= 26 ? rng.range(0, 8) : 0;
  const potential = clamp(Math.round(ability + growth), ability, 200);

  const endDate = contractEnd(rng, today, age, ctx.nation);
  const yearsLeft = (endDate - today) / 365;
  const wage = expectedWeeklyWage(ability, ctx.clubReputation);

  return {
    id: ctx.nextId(),
    firstName: rng.pick(pool.first),
    lastName: rng.pick(pool.last),
    knownAs: null,
    birthDate,
    nationality,
    positions,
    foot: role === 'LB' || role === 'LW' ? (rng.chance(0.8) ? 'left' : 'both') : rng.weighted([['right', 75], ['left', 18], ['both', 7]] as const),
    attributes,
    ability,
    potential,
    personality: {
      professionalism: rng.int(4, 19),
      ambition: rng.int(4, 19),
      loyalty: rng.int(4, 19),
      temperament: rng.int(4, 19),
    },
    clubId: ctx.clubId,
    contract: { wageWeekly: wage, endDate, releaseClause: null },
    value: marketValue({ ability, potential, age: ageOn(birthDate, today), contractYearsLeft: yearsLeft }),
    morale: rng.int(55, 80),
    condition: rng.int(88, 100),
    injury: null,
    suspendedMatches: 0,
    yellowAccum: 0,
    stats: { apps: 0, starts: 0, minutes: 0, goals: 0, assists: 0, yellows: 0, reds: 0, ratingSum: 0 },
    loan: null,
    sellOn: null,
    agentId: null,
  };
}

/** Uma data do arquivo de elencos levada `years` anos à frente (29/02 vira 28/02). */
export function shiftYears(iso: string, years: number): GameDate {
  const { year, month, day } = toYmd(fromIso(iso));
  const y = year + years;
  return gameDate(y, month, month === 2 && day === 29 && !isLeapYear(y) ? 28 : day);
}

/**
 * Jogador real (data/csv/players-*.csv): nome, nascimento, posição, contrato e
 * empréstimo vêm do arquivo; atributos e personalidade são gerados em torno da
 * habilidade dele, e salário e valor seguem as fórmulas do jogo. As datas andam
 * `years` anos para a carreira começar com as idades e os contratos da coleta.
 */
export function realPlayer(ctx: PlayerGenContext, file: SquadPlayerFile, years: number): Player {
  const { rng, today } = ctx;
  const attributes = generateAttributes(rng, file.position, file.ability / 10);
  const secondary = SECONDARY[file.position].filter(() => rng.chance(0.3)).slice(0, 2);
  const positions: Position[] = [file.position, ...secondary];
  const ability = computeAbility({ attributes, positions });
  const potential = clamp(file.potential + ability - file.ability, ability, 200);
  const birthDate = shiftYears(file.birthDate, years);

  const end = file.contractEnd ? shiftYears(file.contractEnd, years) : null;
  const year = toYmd(today).year;
  const fallback = ctx.nation && ctx.nation !== 'BRA' ? gameDate(year + 1, 6, 30) : gameDate(year, 12, 31);
  const endDate = end !== null && end > today ? end : fallback;
  const loanUntil = file.loan ? shiftYears(file.loan.until, years) : null;
  const onLoan = file.loan !== undefined && loanUntil !== null && loanUntil > today && loanUntil <= endDate;

  return {
    id: file.id,
    firstName: file.firstName,
    lastName: file.lastName,
    knownAs: file.knownAs ?? null,
    birthDate,
    nationality: file.nationality,
    positions,
    foot: file.foot,
    attributes,
    ability,
    potential,
    personality: {
      professionalism: rng.int(4, 19),
      ambition: rng.int(4, 19),
      loyalty: rng.int(4, 19),
      temperament: rng.int(4, 19),
    },
    // Empréstimo que já teria acabado: o jogador volta ao dono.
    clubId: file.loan && !onLoan ? file.loan.from : ctx.clubId,
    contract: { wageWeekly: expectedWeeklyWage(ability, ctx.clubReputation), endDate, releaseClause: null },
    value: marketValue({ ability, potential, age: ageOn(birthDate, today), contractYearsLeft: (endDate - today) / 365 }),
    morale: rng.int(55, 80),
    condition: rng.int(88, 100),
    injury: null,
    suspendedMatches: 0,
    yellowAccum: 0,
    stats: { apps: 0, starts: 0, minutes: 0, goals: 0, assists: 0, yellows: 0, reds: 0, ratingSum: 0 },
    loan: onLoan && file.loan ? { parentClubId: file.loan.from, until: loanUntil, wageSharePct: 100 } : null,
    sellOn: null,
    agentId: null,
  };
}

/** Mínimos por posição de um elenco real; o que faltar é gerado. */
const SQUAD_MINIMUM = 22;
const ROLE_MINIMUM: Readonly<Record<Position, number>> = { GK: 3, RB: 2, CB: 3, LB: 2, DM: 1, CM: 2, AM: 1, RW: 1, LW: 1, ST: 2 };

/**
 * Elenco real de um clube, completado com jogadores gerados quando falta gente
 * numa posição ou no total. Os gerados têm o nível médio do elenco real.
 */
export function realSquad(ctx: PlayerGenContext, files: readonly SquadPlayerFile[], years: number): Player[] {
  const squad = files.map((f) => realPlayer(ctx, f, years));
  const here = squad.filter((p) => p.clubId === ctx.clubId);
  const mean = here.length ? here.reduce((s, p) => s + p.ability, 0) / here.length : 72 + ctx.clubReputation * 0.85;
  // O gerador mira 72 + 0,85 × reputação: a reputação equivalente ao nível do elenco.
  const fill: PlayerGenContext = { ...ctx, clubReputation: clamp(Math.round((mean - 72) / 0.85), 1, 100) };
  const count = (role: Position) => here.filter((p) => p.positions[0] === role).length;
  const added: Player[] = [];
  for (const [role, min] of Object.entries(ROLE_MINIMUM) as [Position, number][]) {
    for (let k = count(role); k < min; k++) added.push(generatePlayer(fill, role));
  }
  const template = SQUAD_TEMPLATE.flatMap(([role, n]) => Array.from({ length: n }, () => role));
  for (let i = 0; here.length + added.length < SQUAD_MINIMUM; i++) added.push(generatePlayer(fill, template[i % template.length]!));
  // Folha na mesma escala do elenco que o gerador faria para o clube: as
  // finanças (Fase 4) foram calibradas por ela. Dentro do elenco, quem é
  // melhor ganha mais.
  const reference = generateSquad({ ...ctx, rng: ctx.rng.fork('folha'), nextId: () => 'ref' }).reduce((s, p) => s + (p.contract?.wageWeekly ?? 0), 0);
  const paid = [...here, ...added];
  const raw = paid.map((p) => expectedWeeklyWage(p.ability, ctx.clubReputation));
  const factor = reference / Math.max(1, raw.reduce((s, w) => s + w, 0));
  paid.forEach((p, i) => {
    if (p.contract) p.contract.wageWeekly = cents(Math.max(50_000, Math.round((raw[i]! * factor) / 5_000) * 5_000));
  });
  return [...squad, ...added];
}

export function generateSquad(ctx: PlayerGenContext): Player[] {
  const squad: Player[] = [];
  for (const [role, count] of SQUAD_TEMPLATE) {
    for (let i = 0; i < count; i++) squad.push(generatePlayer(ctx, role));
  }
  return squad;
}

export function generateCoach(
  rng: Rng,
  id: string,
  clubId: string,
  clubReputation: number,
  today: GameDate,
  nation?: string,
): Coach {
  const { nationality, pool } = personOrigin(rng, nation, 0.85);
  const age = rng.int(38, 66);
  const formation: Formation = rng.weighted(FORMATIONS.map((f, i) => [f, [4, 3, 4, 1][i] ?? 1] as const));
  return {
    id,
    firstName: rng.pick(pool.first),
    lastName: rng.pick(pool.last),
    birthDate: addDays(today, -(age * 365 + rng.int(0, 364))),
    nationality,
    formation,
    quality: clamp(Math.round(rng.normal(6 + clubReputation / 10, 2)), 4, 19),
    youthFocus: rng.int(3, 18),
    temperament: rng.int(3, 18),
    reputation: clamp(Math.round(clubReputation + rng.normal(0, 8)), 20, 95),
    clubId,
    contract: { wageWeekly: expectedWeeklyWage(90 + clubReputation * 0.6, clubReputation), endDate: nation && nation !== 'BRA' ? gameDate(toYmd(today).year + rng.int(1, 2), 6, 30) : gameDate(toYmd(today).year + rng.int(0, 1), 12, 31), releaseClause: null },
    // Sorteados por último: não mudam o resto do fluxo do clube.
    ...coachTraits(rng),
    interim: false,
  };
}


/**
 * Jogadores livres no início do mundo (GDD 5.1): gente sem clube, em geral
 * abaixo do nível da Série A, contratável fora da janela.
 */
export function generateFreeAgents(rng: Rng, today: GameDate, nextId: () => string, count: number, nations?: readonly string[]): Player[] {
  const out: Player[] = [];
  for (let i = 0; i < count; i++) {
    const role = rng.weighted(SQUAD_TEMPLATE);
    const p = generatePlayer({ rng, today, clubId: null, clubReputation: rng.int(15, 45), nextId, nation: nations ? nations[i % nations.length] : undefined }, role);
    p.contract = null;
    p.value = marketValue({ ability: p.ability, potential: p.potential, age: ageOn(p.birthDate, today), contractYearsLeft: 0 });
    out.push(p);
  }
  return out;
}
