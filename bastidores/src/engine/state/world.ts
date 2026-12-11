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
 * Estado completo do mundo, versão 3 do save. Os tipos saem dos esquemas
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
  /** Emprestado: volta ao clube de origem em `until`; o clube atual paga `wageSharePct`% do salário. */
  loan: z.object({ parentClubId: z.string(), until: date, wageSharePct: z.number().int().min(0).max(100) }).nullable(),
  /** Percentual de uma venda futura que vai para o clube anterior. */
  sellOn: z.object({ clubId: z.string(), pct: z.number().int().min(0).max(50) }).nullable(),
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

// ------------------------------------------------------------------ mercado

export const DEAL_KINDS = ['transfer', 'loan', 'free', 'precontract', 'renewal'] as const;
export type DealKind = (typeof DEAL_KINDS)[number];

/** Proposta ao clube vendedor (ou do clube comprador, nas propostas recebidas). */
export const bidSchema = z.object({
  fee: money,
  /** 1 = à vista; 2 a 4 parcelas semestrais. */
  installments: z.number().int().min(1).max(4),
  sellOnPct: z.number().int().min(0).max(50),
  /** Só empréstimos: parte do salário que o clube que recebe paga. */
  wageSharePct: z.number().int().min(0).max(100),
});
export type Bid = z.infer<typeof bidSchema>;

/** Termos pessoais oferecidos ao jogador (ou contraproposta dele). */
export const termsSchema = z.object({
  wageWeekly: money,
  signingBonus: money,
  years: z.number().int().min(1).max(5),
  releaseClause: money.nullable(),
});
export type Terms = z.infer<typeof termsSchema>;

export const NEGOTIATION_OUTCOMES = ['signed', 'brokenOff', 'withdrawn', 'lost', 'refused'] as const;
export type NegotiationOutcome = (typeof NEGOTIATION_OUTCOMES)[number];

export const negotiationLogSchema = z.object({
  date,
  actor: z.enum(['you', 'club', 'player']),
  action: z.enum(['bid', 'counter', 'accept', 'breakOff', 'terms', 'withdraw', 'refuse', 'signed', 'lost']),
  fee: money.nullable(),
  wage: money.nullable(),
});
export type NegotiationLog = z.infer<typeof negotiationLogSchema>;

export const negotiationSchema = z.object({
  id: z.string(),
  playerId: z.string(),
  kind: z.enum(DEAL_KINDS),
  sellerId: z.string().nullable(),
  stage: z.enum(['club', 'player', 'closed']),
  outcome: z.enum(NEGOTIATION_OUTCOMES).nullable(),
  startedOn: date,
  updatedOn: date,
  clubRounds: z.number().int().nonnegative(),
  playerRounds: z.number().int().nonnegative(),
  sellerPatience: z.number().int(),
  playerPatience: z.number().int(),
  /** Limites secretos: nunca saem do motor para a interface. */
  hidden: z.object({
    askFee: money,
    minFee: money,
    minWageSharePct: z.number().int().min(0).max(100),
    askWage: money,
    minWage: money,
    minYears: z.number().int().min(1).max(5),
    maxYears: z.number().int().min(1).max(5),
    interest: z.number().int().min(0).max(100),
  }),
  bid: bidSchema.nullable(),
  clubCounter: bidSchema.nullable(),
  agreed: bidSchema.nullable(),
  terms: termsSchema.nullable(),
  playerCounter: termsSchema.nullable(),
  log: z.array(negotiationLogSchema),
});
export type Negotiation = z.infer<typeof negotiationSchema>;

export const OFFER_STATUSES = ['pending', 'accepted', 'rejected', 'withdrawn', 'expired', 'playerRefused'] as const;
export type OfferStatus = (typeof OFFER_STATUSES)[number];

/** Proposta de um clube da IA por um jogador do seu clube. */
export const offerSchema = z.object({
  id: z.string(),
  playerId: z.string(),
  fromClubId: z.string(),
  kind: z.enum(['transfer', 'loan']),
  bid: bidSchema,
  receivedOn: date,
  expiresOn: date,
  status: z.enum(OFFER_STATUSES),
  rounds: z.number().int().nonnegative(),
  /** Teto secreto do comprador. */
  maxFee: money,
});
export type Offer = z.infer<typeof offerSchema>;

export const transferRecordSchema = z.object({
  date,
  playerId: z.string(),
  fromClubId: z.string().nullable(),
  toClubId: z.string().nullable(),
  kind: z.enum(['transfer', 'loan', 'free', 'loanReturn', 'released', 'expired']),
  fee: money,
});
export type TransferRecord = z.infer<typeof transferRecordSchema>;

export const installmentSchema = z.object({ dueDate: date, fromClubId: z.string(), toClubId: z.string(), amount: money });
export type Installment = z.infer<typeof installmentSchema>;

export const marketSchema = z.object({
  seq: z.number().int().nonnegative(),
  shortlist: z.array(z.string()),
  listings: z.record(z.string(), z.object({ transfer: z.boolean(), loan: z.boolean() })),
  negotiations: z.array(negotiationSchema),
  offers: z.array(offerSchema),
  transfers: z.array(transferRecordSchema),
  installments: z.array(installmentSchema),
  /** Conhecimento do seu departamento sobre cada jogador (0 a 100). */
  knowledge: z.record(z.string(), z.number().int().min(0).max(100)),
  missions: z.array(z.object({ playerId: z.string(), startedOn: date, until: date, cost: money })),
  /** Pré-contratos: o jogador chega em `on` com o contrato combinado. */
  pendingMoves: z.array(z.object({ playerId: z.string(), toClubId: z.string(), on: date, contract: contractSchema })),
});
export type MarketState = z.infer<typeof marketSchema>;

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
  market: marketSchema,
});
export type WorldState = z.infer<typeof worldStateSchema>;
