import { addDays, fromIso, isValidYmd, type GameDate } from '../core/gameDate';
import { cents } from '../core/money';
import { Rng } from '../core/rng';
import { NAME_POOLS, type NamePool } from '../data/names';
import { ageOn } from '../people/ability';
import { contractEndFor } from '../market/contracts';
import { BACKGROUNDS, DIRECTOR_ATTRIBUTES, type Background, type DirectorProfile, type JobsState, type Vacancy, type WorldState } from '../state/world';
import { BACKGROUND_RULES, directorWage, startingAttributes, type DirectorAttributes } from './director';

/** Dados da criação do diretor (GDD 3.1), vindos da interface. */
export interface DirectorInput {
  readonly firstName: string;
  readonly lastName: string;
  readonly nickname?: string | null;
  /** AAAA-MM-DD. */
  readonly birthDate: string;
  readonly nationality: string;
  readonly background: Background;
  /** Pontos livres (só "sem experiência"). */
  readonly extra?: Partial<DirectorAttributes>;
  readonly ignoreReputation?: boolean;
}

export const MIN_DIRECTOR_AGE = 25;
export const MAX_DIRECTOR_AGE = 75;
export const NAME_MAX = 40;
/** Vagas abertas quando o mundo nasce. */
export const INITIAL_VACANCIES = 8;
export const VACANCY_DAYS = 45;

export function emptyJobs(): JobsState {
  return { seq: 0, vacancies: [], applications: [], offers: [] };
}

/** Confere a criação do diretor; devolve o perfil e os atributos, ou null. */
export function directorFromInput(input: DirectorInput, today: GameDate, nations: ReadonlySet<string>): { profile: DirectorProfile; attributes: DirectorAttributes } | null {
  const first = input.firstName.trim();
  const last = input.lastName.trim();
  const nick = input.nickname?.trim() || null;
  if (!first || !last || first.length > NAME_MAX || last.length > NAME_MAX || (nick && nick.length > NAME_MAX)) return null;
  if (!BACKGROUNDS.includes(input.background)) return null;
  if (!nations.has(input.nationality)) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(input.birthDate);
  if (!m || !isValidYmd(Number(m[1]), Number(m[2]), Number(m[3]))) return null;
  const birthDate = fromIso(input.birthDate);
  const age = ageOn(birthDate, today);
  if (age < MIN_DIRECTOR_AGE || age > MAX_DIRECTOR_AGE) return null;
  const attributes = startingAttributes(input.background, input.extra ?? {});
  if (!attributes) return null;
  const rules = BACKGROUND_RULES[input.background];
  return {
    attributes,
    profile: {
      firstName: first,
      lastName: last,
      nickname: nick,
      birthDate,
      nationality: input.nationality,
      background: input.background,
      reputation: rules.reputation,
      xp: Object.fromEntries(DIRECTOR_ATTRIBUTES.map((k) => [k, 0])),
      savings: cents(rules.savingsEuros * 100),
      contract: null,
      history: [],
      course: null,
      coursesDone: [],
      ignoreReputation: input.ignoreReputation ?? false,
    },
  };
}

/**
 * Perfil para mundos sem criação de diretor (testes e saves anteriores à
 * Fase 7): nome sorteado, reputação média e sem limite de clube.
 */
export function defaultProfile(world: WorldState): DirectorProfile {
  const rng = Rng.fromSeed(`${world.seed}:director`);
  const nationality = world.region === 'eur' ? 'ENG' : 'BRA';
  const pool = NAME_POOLS[nationality] ?? (NAME_POOLS['BRA'] as NamePool);
  const clubId = world.career.clubId;
  const club = clubId ? world.clubs[clubId] : undefined;
  const hired = world.career.hiredOn ?? world.date;
  return {
    firstName: rng.pick(pool.first),
    lastName: rng.pick(pool.last),
    nickname: null,
    birthDate: addDays(world.date, -(rng.int(38, 52) * 365 + rng.int(0, 364))),
    nationality,
    background: 'none',
    reputation: 50,
    xp: Object.fromEntries(DIRECTOR_ATTRIBUTES.map((k) => [k, 0])),
    savings: cents(100_000 * 100),
    contract: club ? { wageWeekly: directorWage(club.reputation), endDate: contractEndFor(hired, 2), renewalDecided: false } : null,
    history: club ? [{ clubId: club.id, from: hired, to: null, reason: null, seasons: [], honours: [] }] : [],
    course: null,
    coursesDone: [],
    ignoreReputation: true,
  };
}

/**
 * Vagas do início do mundo: metade em clubes pequenos (o diretor novo tem
 * onde começar), metade em qualquer clube. Fluxo aleatório próprio.
 */
export function initialVacancies(world: WorldState): Vacancy[] {
  const rng = Rng.fromSeed(`${world.seed}:vacancies`);
  const clubs = Object.values(world.clubs).sort((a, b) => a.reputation - b.reputation || (a.id < b.id ? -1 : 1));
  const small = clubs.slice(0, Math.max(4, Math.floor(clubs.length / 4)));
  const picked = new Set<string>();
  for (const c of rng.shuffle(small).slice(0, INITIAL_VACANCIES / 2)) picked.add(c.id);
  for (const c of rng.shuffle(clubs)) {
    if (picked.size >= INITIAL_VACANCIES) break;
    picked.add(c.id);
  }
  picked.delete(world.career.clubId ?? '');
  return [...picked].map((clubId) => ({ clubId, openedOn: world.date, closesOn: addDays(world.date, VACANCY_DAYS + rng.int(0, 30)) }));
}

/** Prepara a carreira (perfil, vagas, histórico) num mundo novo ou migrado. */
export function initCareer(world: WorldState, input?: { profile: DirectorProfile; attributes: DirectorAttributes }): void {
  const w = world as WorldState & { jobs?: JobsState; history?: WorldState['history'] };
  const career = world.career as WorldState['career'] & { profile?: DirectorProfile };
  if (input) {
    career.profile = input.profile;
    career.director = { ...input.attributes };
  } else if (!career.profile) career.profile = defaultProfile(world);
  w.history ??= { seasons: [], retired: 0 };
  if (!w.jobs) {
    w.jobs = emptyJobs();
    w.jobs.vacancies = initialVacancies(world);
  }
}
