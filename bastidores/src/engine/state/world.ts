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
 * Estado completo do mundo, versão 8 do save. Os tipos saem dos esquemas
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
  /** Agente que representa o jogador (GDD 5.5), ou nenhum. */
  agentId: z.string().nullable(),
  /** Aposentado (Fase 7): fica no mundo só para o histórico. */
  retired: z.boolean().optional(),
});
export type Player = z.infer<typeof playerSchema>;

export const COACH_STYLES = ['possession', 'counter', 'pressing', 'direct'] as const;
export type CoachStyle = (typeof COACH_STYLES)[number];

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
  /** Quanto insiste no próprio jeito (pedidos, reuniões). */
  rigidity: z.number().int().min(1).max(20),
  style: z.enum(COACH_STYLES),
  reputation: z.number().int().min(1).max(100),
  clubId: z.string().nullable(),
  contract: contractSchema.nullable(),
  /** Interino escolhido pelo diretor depois de uma demissão. */
  interim: z.boolean(),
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
  /** Copas: data de cada fase (a próxima é sorteada quando a anterior acaba). */
  roundDates: z.array(date).optional(),
  /** Copas: clubes com folga na primeira fase. */
  byes: z.array(z.string()).optional(),
  /** Temporada que atravessa o ano (Europa: 2027/28). */
  crossesYear: z.boolean().optional(),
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
  /** Copas: disputa de pênaltis depois do empate. */
  penalties: z.tuple([z.number().int().nonnegative(), z.number().int().nonnegative()]).nullable().optional(),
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

export const DIRECTOR_ATTRIBUTES = ['negotiation', 'talent', 'finance', 'relationships', 'communication', 'politics', 'network'] as const;
export type DirectorAttribute = (typeof DIRECTOR_ATTRIBUTES)[number];

export const EXPECTATIONS = ['title', 'continental', 'topHalf', 'midTable', 'survival'] as const;

/** Trajetória anterior do diretor (GDD 3.1). */
export const BACKGROUNDS = ['exPlayer', 'exAgent', 'executive', 'analyst', 'none'] as const;
export type Background = (typeof BACKGROUNDS)[number];
export const COURSE_IDS = ['management', 'scouting', 'media', 'leadership', 'network', 'law'] as const;
export type CourseId = (typeof COURSE_IDS)[number];
export const LEAVE_REASONS = ['fired', 'resigned', 'contractEnded', 'moved'] as const;
export type LeaveReason = (typeof LEAVE_REASONS)[number];

/** Uma passagem por um clube no currículo do diretor. */
export const stintSchema = z.object({
  clubId: z.string(),
  from: date,
  to: date.nullable(),
  reason: z.enum(LEAVE_REASONS).nullable(),
  /** Temporadas avaliadas: posição final contra a meta. */
  seasons: z.array(z.object({ season: z.number().int(), competitionId: z.string(), position: z.number().int(), target: z.number().int() })),
  /** Títulos e acessos: chave de i18n + competição + temporada. */
  honours: z.array(z.object({ kind: z.enum(['league', 'cup', 'promotion', 'relegation']), competitionId: z.string(), season: z.number().int() })),
});
export type Stint = z.infer<typeof stintSchema>;

/** Quem é o diretor (Fase 7): identidade, reputação, contrato e currículo. */
export const directorProfileSchema = z.object({
  firstName: z.string(),
  lastName: z.string(),
  nickname: z.string().nullable(),
  birthDate: date,
  nationality: nationCode,
  background: z.enum(BACKGROUNDS),
  /** Reputação profissional, 0 a 100: limita os clubes que o aceitam. */
  reputation: pct,
  /** Experiência acumulada por atributo: ao bater o limite, sobe um ponto. */
  xp: z.record(z.string(), z.number().int().nonnegative()),
  savings: money,
  contract: z.object({ wageWeekly: money, endDate: date, renewalDecided: z.boolean() }).nullable(),
  history: z.array(stintSchema),
  course: z.object({ id: z.enum(COURSE_IDS), endsOn: date }).nullable(),
  coursesDone: z.array(z.enum(COURSE_IDS)),
  /** Opção da carreira (GDD 3.3): qualquer clube aceita o diretor. */
  ignoreReputation: z.boolean(),
});
export type DirectorProfile = z.infer<typeof directorProfileSchema>;

export const careerSchema = z.object({
  clubId: z.string().nullable(),
  daysPlayed: z.number().int().nonnegative(),
  /** Relações de 0 a 100 (GDD 7.6). */
  relations: z.object(Object.fromEntries(RELATION_KEYS.map((k) => [k, pct])) as Record<RelationKey, typeof pct>),
  /** Atributos do diretor (GDD 3.1), 1 a 20. A criação do diretor chega na Fase 7. */
  director: z.object(
    Object.fromEntries(DIRECTOR_ATTRIBUTES.map((k) => [k, z.number().int().min(1).max(20)])) as Record<DirectorAttribute, z.ZodNumber>,
  ),
  /** Meta da diretoria para a temporada: posição mínima na liga. */
  goal: z.object({ expectation: z.enum(EXPECTATIONS), position: z.number().int().positive() }).nullable(),
  hiredOn: date.nullable(),
  profile: directorProfileSchema,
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

// ------------------------------------------------------------------ pessoas

export const STAFF_ROLES = ['assistant', 'fitnessCoach', 'goalkeeperCoach', 'doctor', 'physio', 'psychologist', 'analyst', 'headScout'] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

export const staffSchema = z.object({
  id: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  birthDate: date,
  nationality: nationCode,
  role: z.enum(STAFF_ROLES),
  /** Qualidade no cargo, 1 a 20. */
  level: z.number().int().min(1).max(20),
  reputation: z.number().int().min(1).max(100),
  clubId: z.string().nullable(),
  contract: contractSchema.nullable(),
});
export type Staff = z.infer<typeof staffSchema>;

export const agentSchema = z.object({
  id: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  nationality: nationCode,
  size: z.enum(['small', 'medium', 'large']),
  /** Quanto cobra e quanto aperta (1 a 20). */
  greed: z.number().int().min(1).max(20),
  reputation: z.number().int().min(1).max(100),
});
export type Agent = z.infer<typeof agentSchema>;

/** Parâmetro de uma mensagem: texto de dados (nomes), número, data, dinheiro ou outra chave de idioma. */
export const messageParamSchema = z.union([
  z.string(),
  z.number(),
  z.object({ date }),
  z.object({ money }),
  z.object({ key: z.string() }),
]);
export type MessageParam = z.infer<typeof messageParamSchema>;
export type MessageParams = Record<string, MessageParam>;

export const MESSAGE_SENDERS = ['coach', 'president', 'board', 'agent', 'player', 'staff', 'market', 'career'] as const;
export type MessageSender = (typeof MESSAGE_SENDERS)[number];
export const MESSAGE_LINKS = ['meeting', 'request', 'offer', 'negotiation', 'player', 'agent', 'coach', 'screen'] as const;

export const messageSchema = z.object({
  id: z.string(),
  date,
  from: z.enum(MESSAGE_SENDERS),
  /** Nome de quem escreve (dado do mundo), quando é uma pessoa. */
  sender: z.string().nullable(),
  /** Chave de idioma em `messages.<key>`: assunto e texto. */
  key: z.string(),
  params: z.record(z.string(), messageParamSchema),
  important: z.boolean(),
  read: z.boolean(),
  link: z.object({ kind: z.enum(MESSAGE_LINKS), id: z.string() }).nullable(),
});
export type Message = z.infer<typeof messageSchema>;

export const MEETING_TOPICS = [
  'coachCheckIn',
  'coachPressure',
  'presidentReview',
  'playerMinutes',
  'agentThreat',
  'interview',
  // Coletivas (Fase 6, GDD 7.3).
  'pressSigning',
  'pressWindow',
  'pressCrisis',
] as const;
export type MeetingTopic = (typeof MEETING_TOPICS)[number];
export const EFFECT_TARGETS = [...RELATION_KEYS, 'morale', 'agent', 'interest', 'publicRep'] as const;
export type EffectTarget = (typeof EFFECT_TARGETS)[number];

export const meetingSchema = z.object({
  id: z.string(),
  topic: z.enum(MEETING_TOPICS),
  /** Técnico, jogador ou agente com quem se fala; nulo para o presidente. */
  subjectId: z.string().nullable(),
  /** Jogador em pauta (conversa com agente). */
  playerId: z.string().nullable(),
  createdOn: date,
  expiresOn: date,
  status: z.enum(['open', 'done', 'expired']),
  step: z.number().int().nonnegative(),
  answers: z.array(z.string()),
  effects: z.array(z.object({ target: z.enum(EFFECT_TARGETS), delta: z.number().int() })),
  /** Desfecho que a interface mostra depois da escolha (chave). */
  outcome: z.string().nullable(),
});
export type Meeting = z.infer<typeof meetingSchema>;

export const REQUEST_KINDS = ['signing', 'sale', 'staff'] as const;
export type RequestKind = (typeof REQUEST_KINDS)[number];
export const REQUEST_STATUSES = ['open', 'accepted', 'refused', 'fulfilled', 'failed', 'cancelled'] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];

export const coachRequestSchema = z.object({
  id: z.string(),
  kind: z.enum(REQUEST_KINDS),
  coachId: z.string(),
  createdOn: date,
  deadline: date,
  status: z.enum(REQUEST_STATUSES),
  position: positionSchema.nullable(),
  minAbility: z.number().int().nullable(),
  playerId: z.string().nullable(),
  staffRole: z.enum(STAFF_ROLES).nullable(),
});
export type CoachRequest = z.infer<typeof coachRequestSchema>;

export const relationLogSchema = z.object({
  date,
  key: z.enum(RELATION_KEYS),
  delta: z.number().int(),
  reason: z.string(),
  params: z.record(z.string(), messageParamSchema),
});
export type RelationLog = z.infer<typeof relationLogSchema>;

export const peopleSchema = z.object({
  seq: z.number().int().nonnegative(),
  messages: z.array(messageSchema),
  meetings: z.array(meetingSchema),
  requests: z.array(coachRequestSchema),
  relationLog: z.array(relationLogSchema),
  /** Uma foto por semana das relações (as últimas 8), para a linha do tempo. */
  weekly: z.array(z.object({ date, values: z.record(z.string(), z.number()) })),
  agentRelations: z.record(z.string(), z.number().int().min(0).max(100)),
  /** Promessas de minutos a jogadores: cobradas em `until`. */
  promises: z.array(z.object({ playerId: z.string(), until: date, startsAt: z.number().int() })),
  /** "Cobrar resultado em 3 jogos": pontos somados desde a cobrança. */
  ultimatum: z.object({ coachId: z.string(), matches: z.number().int(), points: z.number().int() }).nullable(),
  /** Entrevista com candidato a técnico: válida até `until`. */
  interview: z
    .object({ coachId: z.string(), meetingId: z.string(), fit: z.number().int(), accepted: z.boolean().nullable(), demand: money, until: date })
    .nullable(),
  /** Datas a partir das quais algo pode voltar a acontecer (reclamações, reuniões). */
  cooldowns: z.record(z.string(), date),
  /** Temporada já avaliada pela diretoria. */
  reviewedSeason: z.number().int().nullable(),
});
export type PeopleState = z.infer<typeof peopleSchema>;

// ---------------------------------------------------------------- finanças

export const INCOME_KINDS = ['tv', 'prize', 'gate', 'membership', 'sponsorship', 'merchandising', 'transfers', 'financing'] as const;
export type IncomeKind = (typeof INCOME_KINDS)[number];
export const EXPENSE_KINDS = [
  'wages',
  'staffWages',
  'transfers',
  'agentFees',
  'bonuses',
  'severance',
  'operations',
  'travel',
  'interest',
  'debtPrincipal',
  'fines',
  'works',
] as const;
export type ExpenseKind = (typeof EXPENSE_KINDS)[number];

/** Um mês do livro-caixa: valores em centavos por tipo. `month` = ano × 100 + mês. */
export const ledgerMonthSchema = z.object({
  month: z.number().int(),
  income: z.record(z.string(), money),
  expense: z.record(z.string(), money),
});
export type LedgerMonth = z.infer<typeof ledgerMonthSchema>;

export const SPONSOR_SLOTS = ['master', 'back', 'sleeve', 'shorts', 'naming', 'kit'] as const;
export type SponsorSlot = (typeof SPONSOR_SLOTS)[number];

/** Bônus por meta: paga `amount` se o clube terminar até `position`. */
export const sponsorBonusSchema = z.object({ position: z.number().int().positive(), amount: money });

export const sponsorContractSchema = z.object({
  slot: z.enum(SPONSOR_SLOTS),
  brand: z.string(),
  annualValue: money,
  startDate: date,
  endDate: date,
  bonus: sponsorBonusSchema.nullable(),
  /** Só a fornecedora de material: parte das vendas de camisa que fica com o clube (%). */
  royaltyPct: z.number().int().min(0).max(50),
});
export type SponsorContract = z.infer<typeof sponsorContractSchema>;

export const sponsorOfferSchema = sponsorContractSchema.extend({
  id: z.string(),
  years: z.number().int().min(1).max(5),
  expiresOn: date,
  /** Já pediu mais uma vez nesta proposta. */
  countered: z.boolean(),
});
export type SponsorOffer = z.infer<typeof sponsorOfferSchema>;

export const LOAN_KINDS = ['legacy', 'bank'] as const;
export const loanSchema = z.object({
  id: z.string(),
  clubId: z.string(),
  kind: z.enum(LOAN_KINDS),
  principal: money,
  outstanding: money,
  /** Juros ao ano em pontos-base (1% = 100). */
  annualRateBp: z.number().int().nonnegative(),
  monthlyPayment: money,
  startDate: date,
  endDate: date,
});
export type Loan = z.infer<typeof loanSchema>;

/** Receita antecipada: os pagamentos dessa fonte até `until` já foram recebidos. */
export const advanceSchema = z.object({ clubId: z.string(), source: z.enum(['tv', 'sponsor']), until: date, season: z.number().int() });
export type Advance = z.infer<typeof advanceSchema>;

export const clubFinanceSchema = z.object({
  ledger: z.array(ledgerMonthSchema),
  /** Preço médio do ingresso, mensalidade do sócio e preço da camisa. */
  prices: z.object({ ticket: money, membership: money, shirt: money }),
  members: z.number().int().nonnegative(),
  sponsors: z.array(sponsorContractSchema),
  /** Salários atrasados (centavos) e desde quando. */
  arrears: money,
  arrearsSince: date.nullable(),
  /** Parcelas de transferência vencidas e não pagas. */
  overdue: z.array(installmentSchema.extend({ since: date })),
  /** Penhora: parte da TV e da bilheteria retida pela Justiça (%). */
  garnishPct: z.number().int().min(0).max(100),
  transferBan: z.object({ since: date, reason: z.enum(['overdue', 'ffp']) }).nullable(),
  ffp: z.object({ status: z.enum(['ok', 'warning', 'breach']), checkedOn: date.nullable() }),
  /** Público da temporada: jogos em casa e soma de torcedores. */
  attendance: z.object({ season: z.number().int(), matches: z.number().int(), total: z.number().int() }),
  /** Temporada cuja premiação e bônus já foram pagos. */
  prizeSeason: z.number().int().nullable(),
});
export type ClubFinance = z.infer<typeof clubFinanceSchema>;

export const financeSchema = z.object({
  seq: z.number().int().nonnegative(),
  clubs: z.record(z.string(), clubFinanceSchema),
  loans: z.array(loanSchema),
  advances: z.array(advanceSchema),
  offers: z.array(sponsorOfferSchema),
});
export type FinanceState = z.infer<typeof financeSchema>;

// --------------------------------------------------------- clube vivo (Fase 6)

export const FACILITY_KINDS = ['training', 'medical', 'youth', 'analysis', 'stadium'] as const;
export type FacilityKind = (typeof FACILITY_KINDS)[number];
/** Obras: subir um nível de uma estrutura, ou ampliar o estádio. */
export const WORK_KINDS = [...FACILITY_KINDS, 'expansion'] as const;
export type WorkKind = (typeof WORK_KINDS)[number];

const level = z.number().int().min(1).max(5);
export const facilitiesSchema = z.object(
  Object.fromEntries(FACILITY_KINDS.map((k) => [k, level])) as Record<FacilityKind, typeof level>,
);
export type Facilities = z.infer<typeof facilitiesSchema>;

export const workSchema = z.object({
  id: z.string(),
  clubId: z.string(),
  kind: z.enum(WORK_KINDS),
  startedOn: date,
  endsOn: date,
  totalCost: money,
  monthlyCost: money,
  /** Parcelas já pagas. */
  paidMonths: z.number().int().nonnegative(),
  months: z.number().int().positive(),
  /** Ampliação: lugares a mais quando a obra termina. */
  seats: z.number().int().nonnegative(),
});
export type Work = z.infer<typeof workSchema>;

/** Jovem da base: fica fora do elenco até ser promovido (GDD 7.5). */
export const youthSchema = z.object({
  id: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  birthDate: date,
  nationality: nationCode,
  position: positionSchema,
  foot: z.enum(['left', 'right', 'both']),
  ability: z.number().int().min(1).max(200),
  potential: z.number().int().min(1).max(200),
  professionalism: z.number().int().min(1).max(20),
  /** Temporada em que chegou à base (a geração dele). */
  intake: z.number().int(),
  /** Destaque da última vitrine (Copinha). */
  highlight: z.boolean(),
  /** Clube europeu de olho: pode levá-lo de graça se não assinar contrato. */
  watchedBy: z.string().nullable(),
});
export type Youth = z.infer<typeof youthSchema>;

export const academySchema = z.object({
  youths: z.array(youthSchema),
  /** Temporada da última geração recebida. */
  intakeSeason: z.number().int().nullable(),
  /** Copinha (só Brasil): fase alcançada, de 1 (grupos) a 7 (campeão). */
  showcase: z.object({ season: z.number().int(), stage: z.number().int().min(1).max(7) }).nullable(),
  /** Promovidos ao profissional: quem e quando. */
  promoted: z.array(z.object({ playerId: z.string(), date, season: z.number().int() })),
  /** Perdidos de graça para clubes de fora. */
  lost: z.array(z.object({ name: z.string(), clubId: z.string(), date })),
});
export type AcademyState = z.infer<typeof academySchema>;

export const PRESIDENT_PROFILES = ['vain', 'austere', 'ambitious', 'populist'] as const;
export type PresidentProfile = (typeof PRESIDENT_PROFILES)[number];

export const BOARD_GOAL_KINDS = ['revealYouth', 'cutWages', 'cupRun', 'positiveBalance', 'upgradeFacility'] as const;
export type BoardGoalKind = (typeof BOARD_GOAL_KINDS)[number];

export const boardGoalSchema = z.object({
  kind: z.enum(BOARD_GOAL_KINDS),
  /** Alvo: jovens, % de corte, fase da copa, 0 ou nível. */
  target: z.number().int(),
  /** Referência no início (folha, nível), quando a meta compara. */
  baseline: z.number().int(),
  /** Estrutura em pauta, para "melhorar a estrutura". */
  subjectId: z.string().nullable(),
  status: z.enum(['open', 'met', 'missed']),
});
export type BoardGoal = z.infer<typeof boardGoalSchema>;

export const candidateSchema = z.object({
  id: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  profile: z.enum(PRESIDENT_PROFILES),
  /** Candidato da situação (o presidente atual ou o indicado dele). */
  incumbent: z.boolean(),
});
export type Candidate = z.infer<typeof candidateSchema>;

export const APPROVAL_KINDS = ['transfer', 'loan', 'work'] as const;
export type ApprovalKind = (typeof APPROVAL_KINDS)[number];

export const politicsSchema = z.object({
  president: z.object({ firstName: z.string(), lastName: z.string(), profile: z.enum(PRESIDENT_PROFILES), since: date }),
  /** Situação no conselho deliberativo (%); o resto é oposição. */
  situationPct: pct,
  /** Clubes associativos: próxima eleição. SAF: nenhuma. */
  nextElection: date.nullable(),
  /** Campanha aberta: candidatos e quem o diretor apoia. */
  campaign: z.object({ candidates: z.array(candidateSchema), supported: z.string().nullable() }).nullable(),
  goals: z.array(boardGoalSchema),
  /** Temporada das metas desejadas. */
  goalSeason: z.number().int().nullable(),
  /** Pedidos ao conselho; `ref` liga o pedido a uma negociação ou obra. */
  approvals: z.array(z.object({ date, kind: z.enum(APPROVAL_KINDS), amount: money, approved: z.boolean(), ref: z.string().nullable() })),
  /** Corte de autonomia: o conselho aprova tudo acima de um valor menor. */
  autonomyCut: z.boolean(),
});
export type PoliticsState = z.infer<typeof politicsSchema>;

export const FAN_GROUPS = ['organized', 'loyal', 'family', 'casual', 'corporate'] as const;
export type FanGroup = (typeof FAN_GROUPS)[number];
export const FAN_EXPECTATIONS = ['beatRival', 'keepIdol', 'useYouth'] as const;
export type FanExpectationKind = (typeof FAN_EXPECTATIONS)[number];

export const fansSchema = z.object({
  /** Peso de cada perfil de torcida (%; soma 100). */
  groups: z.object(Object.fromEntries(FAN_GROUPS.map((k) => [k, pct])) as Record<FanGroup, typeof pct>),
  expectations: z.array(
    z.object({ kind: z.enum(FAN_EXPECTATIONS), subjectId: z.string().nullable(), status: z.enum(['open', 'met', 'broken']) }),
  ),
  lastProtest: date.nullable(),
});
export type FansState = z.infer<typeof fansSchema>;

export const journalistSchema = z.object({
  id: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  /** Veículo (nome fictício, dado do mundo). */
  outlet: z.string(),
  /** Credibilidade (1 a 20): quem tem mais erra menos rumores. */
  credibility: z.number().int().min(1).max(20),
  tone: z.enum(['friendly', 'neutral', 'critical']),
});
export type Journalist = z.infer<typeof journalistSchema>;

export const NEWS_KINDS = ['match', 'signing', 'sale', 'rumor', 'leak', 'critique', 'announcement', 'protest', 'politics', 'academy', 'works'] as const;
export type NewsKind = (typeof NEWS_KINDS)[number];

export const newsSchema = z.object({
  id: z.string(),
  date,
  kind: z.enum(NEWS_KINDS),
  journalistId: z.string().nullable(),
  /** Chave em `news.items.<key>`. */
  key: z.string(),
  params: z.record(z.string(), messageParamSchema),
  /** Rumores: verdadeiro ou não (o motor sabe; a interface só depois). */
  truth: z.boolean().nullable(),
  playerId: z.string().nullable(),
});
export type NewsItem = z.infer<typeof newsSchema>;

export const POST_AUTHORS = ['fan', 'journalist', 'player', 'club'] as const;
export const socialPostSchema = z.object({
  id: z.string(),
  date,
  author: z.enum(POST_AUTHORS),
  name: z.string(),
  /** Chave em `news.posts.<key>`. */
  key: z.string(),
  params: z.record(z.string(), messageParamSchema),
  likes: z.number().int().nonnegative(),
});
export type SocialPost = z.infer<typeof socialPostSchema>;

export const pressSchema = z.object({
  journalists: z.array(journalistSchema),
  news: z.array(newsSchema),
  feed: z.array(socialPostSchema),
  /** Reputação pública do diretor (0 a 100), separada da profissional. */
  publicRep: pct,
  /** Negociações que já vazaram (não vazam de novo). */
  leaked: z.array(z.string()),
  /** Contratações já anunciadas ("Here we go"). */
  announced: z.array(z.string()),
});
export type PressState = z.infer<typeof pressSchema>;

export const lifeSchema = z.object({
  seq: z.number().int().nonnegative(),
  facilities: z.record(z.string(), facilitiesSchema),
  works: z.array(workSchema),
  academy: academySchema,
  politics: politicsSchema.nullable(),
  fans: fansSchema.nullable(),
  press: pressSchema,
  /** Datas a partir das quais algo pode voltar a acontecer. */
  cooldowns: z.record(z.string(), date),
});
export type LifeState = z.infer<typeof lifeSchema>;

// --------------------------------------------------------- carreira (Fase 7)

export const APPLICATION_STATUSES = ['interview', 'waiting', 'offered', 'rejected', 'withdrawn'] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];
export const JOB_OFFER_STATUSES = ['pending', 'accepted', 'rejected', 'expired'] as const;
export type JobOfferStatus = (typeof JOB_OFFER_STATUSES)[number];

/** Clube procurando diretor. */
export const vacancySchema = z.object({ clubId: z.string(), openedOn: date, closesOn: date });
export type Vacancy = z.infer<typeof vacancySchema>;

/** Candidatura do diretor a uma vaga, com entrevista em três perguntas. */
export const applicationSchema = z.object({
  id: z.string(),
  clubId: z.string(),
  createdOn: date,
  status: z.enum(APPLICATION_STATUSES),
  answers: z.array(z.string()),
  /** Respostas avaliadas: 0 a 100. */
  fit: z.number().int(),
  decideOn: date.nullable(),
});
export type Application = z.infer<typeof applicationSchema>;

/** Proposta de emprego: de uma entrevista aprovada ou um convite direto. */
export const jobOfferSchema = z.object({
  id: z.string(),
  clubId: z.string(),
  createdOn: date,
  expiresOn: date,
  wageWeekly: money,
  years: z.number().int().min(1).max(4),
  status: z.enum(JOB_OFFER_STATUSES),
  /** Convite sem candidatura. */
  approach: z.boolean(),
});
export type JobOffer = z.infer<typeof jobOfferSchema>;

export const jobsSchema = z.object({
  seq: z.number().int().nonnegative(),
  vacancies: z.array(vacancySchema),
  applications: z.array(applicationSchema),
  offers: z.array(jobOfferSchema),
});
export type JobsState = z.infer<typeof jobsSchema>;

/** Temporada encerrada de um país: classificação final e campeões. */
export const seasonRecordSchema = z.object({
  nation: nationCode,
  season: z.number().int(),
  crossesYear: z.boolean(),
  leagues: z.array(z.object({ competitionId: z.string(), name: z.string(), tier: z.number().int(), order: z.array(z.string()) })),
  cups: z.array(z.object({ competitionId: z.string(), name: z.string(), championId: z.string().nullable() })),
});
export type SeasonRecord = z.infer<typeof seasonRecordSchema>;

export const historySchema = z.object({
  seasons: z.array(seasonRecordSchema),
  /** Aposentados (nome e clube), para o diretor saber quem saiu. */
  retired: z.number().int().nonnegative(),
});
export type HistoryState = z.infer<typeof historySchema>;

export const DATASETS = ['real', 'fictional'] as const;
export type Dataset = (typeof DATASETS)[number];
export const REGIONS = ['bra', 'eur'] as const;
export type Region = (typeof REGIONS)[number];

export const worldStateSchema = z.object({
  seed: z.string().min(1),
  /** Banco de dados do mundo: clubes reais (Fase 5) ou o mundo fictício de teste. */
  dataset: z.enum(DATASETS),
  /** Onde a carreira começa: define a data inicial (GDD 3.2). */
  region: z.enum(REGIONS),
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
  staff: z.record(z.string(), staffSchema),
  agents: z.record(z.string(), agentSchema),
  people: peopleSchema,
  finance: financeSchema,
  life: lifeSchema,
  jobs: jobsSchema,
  history: historySchema,
});
export type WorldState = z.infer<typeof worldStateSchema>;
