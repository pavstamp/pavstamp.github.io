import { z } from 'zod';

/**
 * Esquemas dos arquivos de dados (GDD 11.1). Formato pensado para edição à
 * mão: datas em ISO (AAAA-MM-DD), dinheiro sempre em centavos de euro com o
 * sufixo `Cents` no nome do campo. Todo arquivo é validado ao carregar.
 */

export const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'data no formato AAAA-MM-DD');
export const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'cor no formato #RRGGBB');
export const nationCode = z.string().regex(/^[A-Z]{3}$/, 'código de país com 3 letras (ex.: BRA)');
export const id = z.string().regex(/^[a-z0-9][a-z0-9-]*$/, 'id em minúsculas, números e hífens');
export const cents = z.number().int();
export const attr = z.number().int().min(1).max(20);

export const POSITIONS = ['GK', 'RB', 'CB', 'LB', 'DM', 'CM', 'AM', 'RW', 'LW', 'ST'] as const;
export const positionSchema = z.enum(POSITIONS);
export type Position = z.infer<typeof positionSchema>;

export const ATTRIBUTE_KEYS = [
  // técnicos
  'finishing',
  'passing',
  'dribbling',
  'crossing',
  'tackling',
  'heading',
  // mentais
  'vision',
  'positioning',
  'composure',
  'workRate',
  // físicos
  'pace',
  'stamina',
  'strength',
  // goleiro
  'handling',
  'reflexes',
] as const;
export type AttributeKey = (typeof ATTRIBUTE_KEYS)[number];

export const attributesSchema = z.object(
  Object.fromEntries(ATTRIBUTE_KEYS.map((k) => [k, attr])) as Record<AttributeKey, typeof attr>,
);
export type Attributes = z.infer<typeof attributesSchema>;

export const personalitySchema = z.object({
  professionalism: attr,
  ambition: attr,
  loyalty: attr,
  temperament: attr,
});
export type Personality = z.infer<typeof personalitySchema>;

export const nationSchema = z.object({
  code: nationCode,
  name: z.string().min(1),
  confederation: z.enum(['CONMEBOL', 'UEFA', 'CONCACAF', 'CAF', 'AFC', 'OFC']),
  /** Estrangeiros relacionados por jogo; null = sem limite. */
  foreignersPerMatch: z.number().int().positive().nullable(),
});
export type NationFile = z.infer<typeof nationSchema>;

export const clubFileSchema = z.object({
  id,
  name: z.string().min(1),
  /** Como a torcida e a imprensa chamam o clube (ex.: "Aurora"). */
  popularName: z.string().min(1).max(24),
  shortName: z.string().regex(/^[A-Z]{2,4}$/, 'sigla com 2 a 4 letras maiúsculas'),
  nickname: z.string().min(1).optional(),
  city: z.string().min(1),
  state: z.string().min(1).optional(),
  nation: nationCode,
  colors: z.object({ primary: hexColor, secondary: hexColor }),
  stadium: z.object({ name: z.string().min(1), capacity: z.number().int().min(1_000).max(120_000) }),
  /** 1 a 100: tamanho e prestígio do clube. */
  reputation: z.number().int().min(1).max(100),
  model: z.enum(['association', 'saf']),
  /** Torcedores estimados (milhares). */
  fanBaseThousands: z.number().int().nonnegative(),
  /** Finanças iniciais; sem elas, o jogo deriva da reputação e da divisão. */
  finances: z
    .object({
      balanceCents: cents,
      transferBudgetCents: cents.nonnegative(),
      wageBudgetWeeklyCents: cents.nonnegative(),
      debtCents: cents.nonnegative(),
    })
    .optional(),
  rivals: z.array(id).default([]),
  /** Liga em que o clube começa; sem ela, entra na liga do país pela ordem do arquivo. */
  league: id.optional(),
});
export type ClubFile = z.infer<typeof clubFileSchema>;

export const contractFileSchema = z.object({
  wageWeeklyCents: cents.nonnegative(),
  endDate: isoDate,
  releaseClauseCents: cents.nonnegative().optional(),
});

export const playerFileSchema = z.object({
  id,
  firstName: z.string().min(1),
  lastName: z.string().min(1),
  knownAs: z.string().min(1).optional(),
  birthDate: isoDate,
  nationality: nationCode,
  positions: z.array(positionSchema).min(1).max(4),
  foot: z.enum(['left', 'right', 'both']),
  attributes: attributesSchema,
  /** Potencial oculto, 1 a 200. */
  potential: z.number().int().min(1).max(200),
  personality: personalitySchema,
  clubId: id.nullable(),
  contract: contractFileSchema.nullable(),
});
export type PlayerFile = z.infer<typeof playerFileSchema>;

/**
 * Jogador real de um elenco importado (data/csv/players-*.csv). Atributos,
 * personalidade, salário e valor são gerados no jogo a partir da habilidade.
 */
export const squadPlayerFileSchema = z.object({
  id,
  clubId: id,
  firstName: z.string().min(1),
  lastName: z.string().min(1),
  knownAs: z.string().min(1).optional(),
  birthDate: isoDate,
  nationality: nationCode,
  position: positionSchema,
  foot: z.enum(['left', 'right', 'both']),
  /** Fim do contrato com o dono; sem data, o fim da temporada seguinte. */
  contractEnd: isoDate.optional(),
  /** Emprestado por outro clube do jogo até a data. */
  loan: z.object({ from: id, until: isoDate }).optional(),
  ability: z.number().int().min(1).max(200),
  potential: z.number().int().min(1).max(200),
});
export type SquadPlayerFile = z.infer<typeof squadPlayerFileSchema>;

/** Um arquivo de elencos: o ano da coleta (as datas andam com o ano de início) e os jogadores. */
export const squadFileSchema = z.object({
  snapshotYear: z.number().int(),
  players: z.array(squadPlayerFileSchema),
});
export type SquadFile = z.infer<typeof squadFileSchema>;

export const FORMATIONS = ['4-3-3', '4-4-2', '4-2-3-1', '3-5-2'] as const;
export const formationSchema = z.enum(FORMATIONS);
export type Formation = z.infer<typeof formationSchema>;

export const coachFileSchema = z.object({
  id,
  firstName: z.string().min(1),
  lastName: z.string().min(1),
  birthDate: isoDate,
  nationality: nationCode,
  formation: formationSchema,
  /** Qualidade geral do trabalho, 1 a 20. */
  quality: attr,
  /** Uso de jovens, 1 a 20. */
  youthFocus: attr,
  temperament: attr,
  reputation: z.number().int().min(1).max(100),
  clubId: id.nullable(),
  contract: contractFileSchema.nullable(),
});
export type CoachFile = z.infer<typeof coachFileSchema>;

export const competitionFileSchema = z.object({
  id,
  name: z.string().min(1),
  shortName: z.string().min(1),
  nation: nationCode,
  type: z.enum(['league', 'cup']),
  tier: z.number().int().min(1).max(10),
  teams: z.number().int().min(2).max(64),
  /** Turnos: 2 = ida e volta. */
  legs: z.number().int().min(1).max(4),
  points: z.object({ win: z.number().int(), draw: z.number().int(), loss: z.number().int() }).default({ win: 3, draw: 1, loss: 0 }),
  tiebreakers: z.array(z.enum(['wins', 'goalDifference', 'goalsFor', 'headToHead'])).min(1).default(['wins', 'goalDifference', 'goalsFor']),
  promotion: z.number().int().nonnegative().default(0),
  relegation: z.number().int().nonnegative().default(0),
  calendarId: id,
  simParamsId: id,
  /** Copas: ligas cujos clubes entram (todos os clubes delas). */
  entrants: z.array(id).optional(),
  /** Copas: prêmio ao vencedor de cada fase, da primeira à final. */
  prizeByRoundCents: z.array(z.number().int().nonnegative()).optional(),
});
export type CompetitionFile = z.infer<typeof competitionFileSchema>;

/** Parâmetros da simulação por liga (GDD 8.1): calibrados contra médias reais. */
export const simParamsSchema = z.object({
  id,
  /** Gols esperados de um time médio contra outro igual, em campo neutro. */
  baseXg: z.number().positive(),
  /** Vantagem do mandante, multiplicador log (xG casa × e^(h/2), fora × e^(−h/2)). */
  homeAdvantage: z.number().min(0).max(1),
  /** Sensibilidade do xG à diferença de força (por ponto de atributo). */
  strengthSlope: z.number().positive(),
  /** xG médio por finalização (para gerar o número de chutes). */
  xgPerShot: z.number().positive().max(1),
  /** Cartões amarelos por time por jogo. */
  yellowsPerTeam: z.number().nonnegative(),
  /** Chance de vermelho direto por time por jogo. */
  redChancePerTeam: z.number().min(0).max(1),
  /** Chance de lesão por jogador por jogo. */
  injuryChancePerPlayer: z.number().min(0).max(1),
  /** Preço médio do ingresso, em centavos. */
  ticketPriceCents: cents.positive(),
});
export type SimParams = z.infer<typeof simParamsSchema>;

const money = z.number().int().nonnegative();
const share = z.number().min(0).max(1);

/** Regras financeiras de um país (GDD 6): receitas, custos, dívidas e orçamento. */
export const financeRulesSchema = z.object({
  id,
  nation: z.string().length(3),
  ffpRegime: z.enum(['bra', 'uefa', 'eng']),
  /** TV: cota fixa por clube e bolo variável dividido pela posição. */
  tv: z.object({ fixedPerClubCents: money, variablePoolCents: money }),
  prizeByPositionCents: z.array(money).min(1),
  ticket: z.object({ referenceCents: money, minCents: money, maxCents: money, elasticity: z.number().nonnegative() }),
  membership: z.object({
    referenceCents: money,
    minCents: money,
    maxCents: money,
    /** Sócios = baseRate × torcida (mil)^exponent. */
    baseRate: z.number().positive(),
    exponent: z.number().positive(),
    elasticity: z.number().nonnegative(),
    /** Parte da distância até o número-alvo de sócios percorrida por mês. */
    drift: share,
  }),
  merch: z.object({ referenceShirtCents: money, minCents: money, maxCents: money, shirtsPerThousandFans: z.number().nonnegative(), elasticity: z.number().nonnegative() }),
  sponsorship: z.object({
    masterBaseCents: money,
    masterTopCents: money,
    slotShares: z.record(z.string(), z.number().nonnegative()),
    royaltyPctMin: z.number().int().min(0).max(50),
    royaltyPctMax: z.number().int().min(0).max(50),
  }),
  operations: z.object({ baseYearCents: money, perSeatYearCents: money, perReputationYearCents: money, travelPerAwayCents: money }),
  debt: z.object({
    legacyAnnualBp: z.number().int().nonnegative(),
    legacyYears: z.number().int().positive(),
    bankBaseAnnualBp: z.number().int().nonnegative(),
    bankRiskBp: z.number().int().nonnegative(),
    financeAttributeBp: z.number().int().nonnegative(),
    maxRevenueShare: share,
    overdraftMonthlyBp: z.number().int().nonnegative(),
    overdraftRevenueShare: share,
  }),
  advance: z.object({ discountBp: z.number().int().nonnegative(), financeAttributeBp: z.number().int().nonnegative() }),
  arrears: z.object({ garnishAfterDays: z.number().int().positive(), garnishPct: z.number().int().min(0).max(100) }),
  budget: z.object({ reallocationWeeks: z.number().int().positive() }),
  /** Multiplicador de TV e premiação por divisão (1ª, 2ª, 3ª…). */
  tierScale: z.array(z.number().positive()).min(1).default([1]),
});
export type FinanceRules = z.infer<typeof financeRulesSchema>;

/** Fair play financeiro (GDD 6.5): parâmetros por região, a conferir nos regulamentos vigentes. */
export const ffpRulesSchema = z.discriminatedUnion('regime', [
  z.object({ regime: z.literal('bra'), overdueGraceDays: z.number().int().nonnegative(), arrearsGraceDays: z.number().int().nonnegative() }),
  z.object({ regime: z.literal('uefa'), squadCostRatioMax: z.number().positive(), warningRatio: z.number().positive() }),
  z.object({ regime: z.literal('eng'), lossLimitCents: money, warningShare: share }),
]);
export type FfpRules = z.infer<typeof ffpRulesSchema>;

/** Modelo de calendário de uma liga: como distribuir as rodadas no ano. */
export const calendarTemplateSchema = z.object({
  id,
  /** Primeira rodada no primeiro sábado a partir desta data (MM-DD). */
  firstRoundOnOrAfter: z.string().regex(/^\d{2}-\d{2}$/),
  /** Semanas (contadas de 0) que também têm uma rodada no meio da semana. */
  midweekRoundWeeks: z.array(z.number().int().nonnegative()),
  /** Semanas sem rodada (datas FIFA, pausas). */
  breakWeeks: z.array(z.number().int().nonnegative()).default([]),
  /** Janelas de transferência (MM-DD a MM-DD, inclusivas), GDD 4.3. */
  transferWindows: z.array(z.object({ from: z.string().regex(/^\d{2}-\d{2}$/), to: z.string().regex(/^\d{2}-\d{2}$/) })).default([]),
  /** Copas: semana (contada de 0) de cada fase, jogada na quarta-feira. */
  roundWeeks: z.array(z.number().int().nonnegative()).default([]),
});
export type CalendarTemplate = z.infer<typeof calendarTemplateSchema>;

/** Valida um arquivo e devolve erro legível com o caminho do campo. */
export function parseDataFile<T>(schema: z.ZodType<T>, raw: unknown, fileName: string): T {
  const result = schema.safeParse(raw);
  if (result.success) return result.data;
  const lines = result.error.issues.map((issue) => `  ${issue.path.join('.') || '(raiz)'}: ${issue.message}`);
  throw new Error(`${fileName} inválido:\n${lines.join('\n')}`);
}
