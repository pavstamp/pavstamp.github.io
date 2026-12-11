import { z } from 'zod';
import type { GameDate } from '../core/gameDate';
import type { Cents } from '../core/money';
import {
  attributesSchema,
  formationSchema,
  nationCode,
  personalitySchema,
  positionSchema,
  hexColor,
} from '../data/schemas';

/**
 * Estado completo do mundo, versão 2 do save. Os tipos saem dos esquemas
 * Zod, então o que o save valida é exatamente o que o motor usa.
 */
const date = z.number().int().transform((n) => n as GameDate);
const money = z.number().int().transform((n) => n as Cents);
const pct = z.number().min(0).max(100);

export const contractSchema = z.object({
  wageWeekly: money,
  endDate: date,
  releaseClause: money.nullable(),
});
export type Contract = z.infer<typeof contractSchema>;

export const INJURY_KINDS = ['muscle', 'hamstring', 'ankle', 'knee', 'bruise'] as const;
export const injurySchema = z.object({ kind: z.enum(INJURY_KINDS), until: date });
export type Injury = z.infer<typeof injurySchema>;

export const seasonStatsSchema = z.object({
  apps: z.number().int().nonnegative(),
  starts: z.number().int().nonnegative(),
  minutes: z.number().int().nonnegative(),
  goals: z.number().int().nonnegative(),
  assists: z.number().int().nonnegative(),
  yellows: z.number().int().nonnegative(),
  reds: z.number().int().nonnegative(),
  /** Soma das notas × 10 (inteiro), para a média. */
  ratingSum: z.number().int().nonnegative(),
});
export type SeasonStats = z.infer<typeof seasonStatsSchema>;

export const playerSchema = z.object({
  id: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  knownAs: z.string().nullable(),
  birthDate: date,
  nationality: nationCode,
  positions: z.array(positionSchema).min(1),
  foot: z.enum(['left', 'right', 'both']),
  attributes: attributesSchema,
  /** Habilidade atual (1 a 200), recalculada a partir dos atributos. */
  ability: z.number().int().min(1).max(200),
  potential: z.number().int().min(1).max(200),
  personality: personalitySchema,
  clubId: z.string().nullable(),
  contract: contractSchema.nullable(),
  value: money,
  morale: pct,
  condition: pct,
  injury: injurySchema.nullable(),
  suspendedMatches: z.number().int().nonnegative(),
  yellowAccum: z.number().int().nonnegative(),
  stats: seasonStatsSchema,
});
export type Player = z.infer<typeof playerSchema>;

export const coachSchema = z.object({
  id: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  birthDate: date,
  nationality: nationCode,
  formation: formationSchema,
  quality: z.number().int().min(1).max(20),
  youthFocus: z.number().int().min(1).max(20),
  temperament: z.number().int().min(1).max(20),
  reputation: z.number().int().min(1).max(100),
  clubId: z.string().nullable(),
  contract: contractSchema.nullable(),
});
export type Coach = z.infer<typeof coachSchema>;

export const clubSchema = z.object({
  id: z.string(),
  name: z.string(),
  popularName: z.string(),
  shortName: z.string(),
  nickname: z.string().nullable(),
  city: z.string(),
  state: z.string().nullable(),
  nation: nationCode,
  colors: z.object({ primary: hexColor, secondary: hexColor }),
  stadium: z.object({ name: z.string(), capacity: z.number().int().positive() }),
  reputation: z.number().int().min(1).max(100),
  model: z.enum(['association', 'saf']),
  fanBaseThousands: z.number().int().nonnegative(),
  finances: z.object({
    balance: money,
    transferBudget: money,
    wageBudgetWeekly: money,
    debt: money,
  }),
  rivals: z.array(z.string()),
  coachId: z.string().nullable(),
});
export type Club = z.infer<typeof clubSchema>;

export const competitionSchema = z.object({
  id: z.string(),
  name: z.string(),
  shortName: z.string(),
  nation: nationCode,
  type: z.enum(['league', 'cup']),
  tier: z.number().int(),
  season: z.number().int(),
  clubIds: z.array(z.string()),
  points: z.object({ win: z.number().int(), draw: z.number().int(), loss: z.number().int() }),
  tiebreakers: z.array(z.enum(['wins', 'goalDifference', 'goalsFor', 'headToHead'])),
  promotion: z.number().int(),
  relegation: z.number().int(),
  simParamsId: z.string(),
  rounds: z.number().int().positive(),
});
export type Competition = z.infer<typeof competitionSchema>;

export const fixtureSchema = z.object({
  id: z.string(),
  competitionId: z.string(),
  round: z.number().int().positive(),
  date,
  homeId: z.string(),
  awayId: z.string(),
  score: z.tuple([z.number().int().nonnegative(), z.number().int().nonnegative()]).nullable(),
});
export type Fixture = z.infer<typeof fixtureSchema>;

const side = z.enum(['home', 'away']);
export const matchReportSchema = z.object({
  fixtureId: z.string(),
  goals: z.array(z.object({ minute: z.number().int(), side, scorerId: z.string(), assistId: z.string().nullable(), penalty: z.boolean() })),
  cards: z.array(z.object({ minute: z.number().int(), side, playerId: z.string(), red: z.boolean() })),
  injuries: z.array(z.object({ minute: z.number().int(), side, playerId: z.string(), days: z.number().int() })),
  subs: z.array(z.object({ minute: z.number().int(), side, offId: z.string(), onId: z.string() })),
  stats: z.object({
    possession: z.tuple([z.number(), z.number()]),
    shots: z.tuple([z.number().int(), z.number().int()]),
    onTarget: z.tuple([z.number().int(), z.number().int()]),
    /** xG × 100, inteiro. */
    xg: z.tuple([z.number().int(), z.number().int()]),
  }),
  lineups: z.object({
    home: z.array(z.object({ playerId: z.string(), slot: positionSchema, minutes: z.number().int(), rating: z.number().int() })),
    away: z.array(z.object({ playerId: z.string(), slot: positionSchema, minutes: z.number().int(), rating: z.number().int() })),
  }),
  formations: z.tuple([formationSchema, formationSchema]),
  motmId: z.string(),
  attendance: z.number().int().nonnegative(),
  gate: money,
});
export type MatchReport = z.infer<typeof matchReportSchema>;
export type Side = z.infer<typeof side>;

export const RELATION_KEYS = ['president', 'coach', 'dressingRoom', 'fans', 'board'] as const;
export type RelationKey = (typeof RELATION_KEYS)[number];

export const careerSchema = z.object({
  clubId: z.string().nullable(),
  daysPlayed: z.number().int().nonnegative(),
  /** Relações de 0 a 100 (GDD 7.6). Valores neutros até a Fase 3. */
  relations: z.object(Object.fromEntries(RELATION_KEYS.map((k) => [k, pct])) as Record<RelationKey, typeof pct>),
});
export type CareerState = z.infer<typeof careerSchema>;

export const worldStateSchema = z.object({
  seed: z.string().min(1),
  rng: z.tuple([z.number().int(), z.number().int(), z.number().int(), z.number().int()]),
  date,
  startDate: date,
  season: z.number().int(),
  career: careerSchema,
  clubs: z.record(z.string(), clubSchema),
  players: z.record(z.string(), playerSchema),
  coaches: z.record(z.string(), coachSchema),
  competitions: z.record(z.string(), competitionSchema),
  fixtures: z.array(fixtureSchema),
  reports: z.record(z.string(), matchReportSchema),
});
export type WorldState = z.infer<typeof worldStateSchema>;
