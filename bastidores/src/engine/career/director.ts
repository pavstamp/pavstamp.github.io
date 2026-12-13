import { cents, type Cents } from '../core/money';
import { hashString } from '../core/rng';
import { DIRECTOR_ATTRIBUTES, PRESIDENT_PROFILES, type Background, type CourseId, type DirectorAttribute, type PresidentProfile } from '../state/world';

/**
 * Regras puras do diretor (GDD 3.1): trajetória, atributos, reputação,
 * experiência, cursos, salário e entrevistas de emprego.
 */

export type DirectorAttributes = Record<DirectorAttribute, number>;

export const ATTR_MIN = 1;
export const ATTR_MAX = 20;
/** Sem experiência: todos os atributos começam aqui e há pontos livres. */
export const FREE_BASE = 8;
export const FREE_POINTS = 14;
/** Teto de um atributo comprado com pontos livres. */
export const FREE_CAP = 15;
/** Clubes acessíveis: reputação do clube até a do diretor mais esta margem. */
export const REPUTATION_MARGIN = 25;

export interface BackgroundRules {
  readonly attributes: DirectorAttributes;
  readonly reputation: number;
  readonly savingsEuros: number;
  /** Ajuste das relações ao assumir um clube. */
  readonly relations: Partial<Record<'dressingRoom' | 'fans' | 'board', number>>;
  /** Ajuste da reputação pública inicial. */
  readonly publicRep: number;
}

const attrs = (negotiation: number, talent: number, finance: number, relationships: number, communication: number, politics: number, network: number): DirectorAttributes => ({
  negotiation,
  talent,
  finance,
  relationships,
  communication,
  politics,
  network,
});

export const BACKGROUND_RULES: Readonly<Record<Background, BackgroundRules>> = {
  // Conhecido pelo elenco e pela imprensa, fraco em finanças.
  exPlayer: { attributes: attrs(9, 12, 6, 14, 13, 9, 12), reputation: 45, savingsEuros: 400_000, relations: { dressingRoom: 10 }, publicRep: 10 },
  // Rede de contatos e negociação; a torcida desconfia.
  exAgent: { attributes: attrs(15, 11, 9, 10, 9, 8, 15), reputation: 38, savingsEuros: 250_000, relations: { fans: -10 }, publicRep: -5 },
  // Orçamento e patrocínio; avalia mal jogadores.
  executive: { attributes: attrs(12, 6, 15, 9, 10, 12, 9), reputation: 40, savingsEuros: 150_000, relations: { board: 8 }, publicRep: 0 },
  // Enxerga talento cedo, pouca reputação.
  analyst: { attributes: attrs(9, 16, 9, 9, 7, 7, 8), reputation: 28, savingsEuros: 40_000, relations: {}, publicRep: -5 },
  none: { attributes: attrs(FREE_BASE, FREE_BASE, FREE_BASE, FREE_BASE, FREE_BASE, FREE_BASE, FREE_BASE), reputation: 20, savingsEuros: 20_000, relations: {}, publicRep: -5 },
};

/**
 * Atributos finais na criação. Só "sem experiência" aceita pontos livres:
 * até {@link FREE_POINTS} no total, cada atributo até {@link FREE_CAP}.
 */
export function startingAttributes(background: Background, extra: Partial<DirectorAttributes> = {}): DirectorAttributes | null {
  const base = { ...BACKGROUND_RULES[background].attributes };
  const spent = Object.values(extra).reduce((s, v) => s + (v ?? 0), 0);
  if (spent === 0) return base;
  if (background !== 'none' || spent > FREE_POINTS) return null;
  for (const k of DIRECTOR_ATTRIBUTES) {
    const add = extra[k] ?? 0;
    if (!Number.isInteger(add) || add < 0 || base[k] + add > FREE_CAP) return null;
    base[k] += add;
  }
  return base;
}

/** Experiência para o próximo ponto: atributos altos sobem devagar. */
export function xpToNext(value: number): number {
  return 6 + value;
}

/** Soma experiência; devolve os pontos ganhos (o atributo não passa de 20). */
export function gainXp(value: number, xp: number, amount: number): { value: number; xp: number; gained: number } {
  let v = value;
  let x = xp + amount;
  let gained = 0;
  while (v < ATTR_MAX && x >= xpToNext(v)) {
    x -= xpToNext(v);
    v++;
    gained++;
  }
  if (v >= ATTR_MAX) x = 0;
  return { value: v, xp: x, gained };
}

export interface Course {
  readonly id: CourseId;
  readonly gains: Partial<DirectorAttributes>;
  readonly costEuros: number;
  readonly days: number;
  readonly minReputation: number;
}

/** Cursos pagos do bolso do diretor (GDD 3.1). Cada um, uma vez na carreira. */
export const COURSES: readonly Course[] = [
  { id: 'media', gains: { communication: 2 }, costEuros: 9_000, days: 30, minReputation: 0 },
  { id: 'scouting', gains: { talent: 2 }, costEuros: 12_000, days: 45, minReputation: 0 },
  { id: 'law', gains: { negotiation: 1, politics: 1 }, costEuros: 15_000, days: 45, minReputation: 0 },
  { id: 'management', gains: { finance: 1, negotiation: 1 }, costEuros: 18_000, days: 60, minReputation: 20 },
  { id: 'leadership', gains: { relationships: 1, politics: 1 }, costEuros: 20_000, days: 60, minReputation: 30 },
  { id: 'network', gains: { network: 2 }, costEuros: 25_000, days: 75, minReputation: 40 },
];

export function course(id: CourseId): Course {
  const c = COURSES.find((x) => x.id === id);
  if (!c) throw new Error(`unknown course ${id}`);
  return c;
}

/** Salário semanal de um diretor num clube, pela reputação do clube. */
export function directorWage(clubReputation: number): Cents {
  const euros = 1_500 * Math.exp((clubReputation - 40) / 15);
  return cents(Math.round(euros / 100) * 100 * 100);
}

/** O clube aceita o diretor? (a opção "ignorar reputação" libera todos) */
export function canManage(directorRep: number, clubRep: number, ignore: boolean): boolean {
  return ignore || clubRep <= directorRep + REPUTATION_MARGIN;
}

/** Reputação profissional limitada a 0–100, inteira. */
export function clampRep(v: number): number {
  return Math.max(0, Math.min(100, Math.round(v)));
}

// ---------------------------------------------------------------- entrevista

export const INTERVIEW_QUESTIONS = ['project', 'budget', 'coach'] as const;
export type InterviewQuestion = (typeof INTERVIEW_QUESTIONS)[number];

type Weights = Readonly<Record<PresidentProfile, number>>;
const w = (vain: number, austere: number, ambitious: number, populist: number): Weights => ({ vain, austere, ambitious, populist });

/** Respostas possíveis e o quanto agradam a cada perfil de presidente. */
export const INTERVIEW_OPTIONS: Readonly<Record<InterviewQuestion, Readonly<Record<string, Weights>>>> = {
  project: {
    titlesNow: w(2, -1, 2, 0),
    youth: w(-1, 1, 0, 2),
    stability: w(-1, 2, -1, 0),
    bigNames: w(2, -2, 1, 1),
  },
  budget: {
    needMoney: w(1, -2, 2, 0),
    withinMeans: w(0, 2, -1, 0),
    sellToBuy: w(0, 1, 1, -1),
  },
  coach: {
    keepCoach: w(0, 1, -1, 1),
    bringOwn: w(1, -1, 1, 0),
    evaluate: w(0, 1, 0, 0),
  },
};

export function optionsFor(question: InterviewQuestion): readonly string[] {
  return Object.keys(INTERVIEW_OPTIONS[question]);
}

/** Perfil do presidente de um clube da IA: fixo por mundo, sem sorteio. */
export function presidentProfileOf(seed: string, clubId: string): PresidentProfile {
  return PRESIDENT_PROFILES[hashString(`${seed}:pres:${clubId}`) % PRESIDENT_PROFILES.length] as PresidentProfile;
}

/** Nota da entrevista (0 a 100): respostas, comunicação e folga de reputação. */
export function interviewScore(ctx: {
  readonly answers: readonly string[];
  readonly profile: PresidentProfile;
  readonly communication: number;
  readonly directorRep: number;
  readonly clubRep: number;
  readonly noise: number;
}): number {
  let fit = 0;
  ctx.answers.forEach((a, i) => {
    const q = INTERVIEW_QUESTIONS[i];
    fit += q ? (INTERVIEW_OPTIONS[q][a]?.[ctx.profile] ?? 0) : 0;
  });
  const slack = ctx.directorRep + REPUTATION_MARGIN - ctx.clubRep;
  const raw = 50 + fit * 7 + (ctx.communication - 10) * 1.5 + Math.max(-15, Math.min(15, slack * 0.6)) + ctx.noise;
  return Math.max(0, Math.min(100, Math.round(raw)));
}

/** Nota mínima para o clube oferecer o emprego. */
export const HIRE_SCORE = 55;
