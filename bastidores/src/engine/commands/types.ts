import type { GameDate } from '../core/gameDate';
import type { Cents } from '../core/money';
import type { AttributeKey, Formation, Position, Personality } from '../data/schemas';
import type { ContractHorizon } from '../market/contracts';
import type { ScoutGrade } from '../market/scouting';
import type { WindowStatus } from '../market/windows';
import type {
  Bid,
  DealKind,
  Fixture,
  Injury,
  MatchReport,
  NegotiationLog,
  NegotiationOutcome,
  OfferStatus,
  RelationKey,
  SeasonStats,
  Terms,
  TransferRecord,
} from '../state/world';

export type { Bid, DealKind, Terms, NegotiationOutcome, OfferStatus, ContractHorizon, ScoutGrade, WindowStatus };

/**
 * Comandos e consultas tipados: a única forma de a interface falar com o
 * motor. Códigos de erro e de evento são chaves, nunca texto: a interface
 * traduz tudo via i18n.
 */
export interface CommandMap {
  /** Avança N dias de jogo (1 a 366), sem parar em jogos. */
  advanceDays: { readonly days: number };
  /** Avança até o próximo evento que pede atenção (hoje: o próximo jogo). */
  continue: object;
  /** Simula até a data indicada (exclusiva de hoje, no máximo +366 dias). */
  advanceTo: { readonly date: GameDate };
  /** Aceita o cargo de diretor de futebol num clube. */
  takeJob: { readonly clubId: string };
  /** Põe ou tira um jogador da lista de observação. */
  setShortlist: { readonly playerId: string; readonly on: boolean };
  /** Abre conversa: compra, empréstimo, pré-contrato ou renovação. Livres viram `free`. */
  startNegotiation: { readonly playerId: string; readonly kind: 'transfer' | 'loan' | 'precontract' | 'renewal' };
  /** Proposta ao clube dono do jogador. */
  submitBid: { readonly negotiationId: string; readonly bid: Bid };
  /** Aceita a contraproposta pendente (do clube ou do jogador). */
  acceptCounter: { readonly negotiationId: string };
  /** Termos pessoais para o jogador. */
  submitTerms: { readonly negotiationId: string; readonly terms: Terms };
  withdrawNegotiation: { readonly negotiationId: string };
  /** Lista de transferência e de empréstimo do seu elenco. */
  setListing: { readonly playerId: string; readonly transfer: boolean; readonly loan: boolean };
  /** Responde a uma proposta recebida; `counter` pede outro valor. */
  respondOffer: { readonly offerId: string; readonly action: 'accept' | 'reject' | 'counter'; readonly fee?: Cents };
  /** Rescinde o contrato pagando a multa. */
  releasePlayer: { readonly playerId: string };
  /** Manda um olheiro observar um jogador. */
  scoutPlayer: { readonly playerId: string };
}

export type CommandType = keyof CommandMap;
export type Command = { [K in CommandType]: { readonly type: K } & CommandMap[K] }[CommandType];

export type EngineErrorCode =
  | 'invalidDays'
  | 'invalidDate'
  | 'noCareer'
  | 'saveNotFound'
  | 'saveCorrupted'
  | 'saveTooNew'
  | 'seasonOver'
  | 'alreadyEmployed'
  | 'unknownClub'
  | 'unknownPlayer'
  | 'unknownNegotiation'
  | 'unknownOffer'
  | 'windowClosed'
  | 'ownPlayer'
  | 'notOwnPlayer'
  | 'onLoan'
  | 'negotiationExists'
  | 'negotiationClosed'
  | 'wrongStage'
  | 'invalidBid'
  | 'invalidTerms'
  | 'transferBudgetExceeded'
  | 'wageBudgetExceeded'
  | 'squadFull'
  | 'squadTooSmall'
  | 'tooSoon'
  | 'tooEarly'
  | 'scoutsBusy'
  | 'alreadyKnown'
  | 'alreadyScouting'
  | 'offerClosed';

export interface EngineError {
  readonly code: EngineErrorCode;
}

export type DomainEvent =
  | { readonly type: 'advanced'; readonly from: GameDate; readonly to: GameDate }
  | { readonly type: 'matchPlayed'; readonly fixtureId: string; readonly involvesCareerClub: boolean }
  | { readonly type: 'jobTaken'; readonly clubId: string }
  | { readonly type: 'shortlistChanged'; readonly playerId: string; readonly on: boolean }
  | { readonly type: 'listingChanged'; readonly playerId: string }
  | {
      readonly type: 'negotiationUpdated';
      readonly negotiationId: string;
      readonly reaction: 'opened' | 'accepted' | 'countered' | 'brokenOff' | 'refused' | 'signed' | 'withdrawn' | 'lost';
    }
  | {
      readonly type: 'transferCompleted';
      readonly playerId: string;
      readonly fromClubId: string | null;
      readonly toClubId: string | null;
      readonly kind: TransferRecord['kind'];
      readonly fee: Cents;
      readonly involvesCareerClub: boolean;
    }
  | { readonly type: 'offerReceived'; readonly offerId: string }
  | { readonly type: 'offerUpdated'; readonly offerId: string; readonly status: OfferStatus }
  | { readonly type: 'scoutReport'; readonly playerId: string }
  | { readonly type: 'scoutSent'; readonly playerId: string }
  | { readonly type: 'windowClosing'; readonly date: GameDate };

export type CommandResult =
  | { readonly ok: true; readonly events: readonly DomainEvent[] }
  | { readonly ok: false; readonly error: EngineError };

export interface ClubRef {
  readonly id: string;
  readonly name: string;
  /** Nome curto de uso diário; listas e tabelas usam este. */
  readonly popularName: string;
  readonly shortName: string;
  readonly primaryColor: string;
  readonly secondaryColor: string;
}

export interface NextMatch {
  readonly fixtureId: string;
  readonly date: GameDate;
  readonly competitionShort: string;
  readonly round: number;
  readonly home: ClubRef;
  readonly away: ClubRef;
}

/** Resumo que a moldura (barra superior e lateral) precisa a todo momento. */
export interface ShellSummary {
  readonly date: GameDate;
  readonly season: number;
  readonly career: { readonly startDate: GameDate; readonly daysPlayed: number };
  readonly club: ClubRef | null;
  /** Próximo compromisso (jogo, prazo); null quando não há nada marcado. */
  readonly nextCommitment: { readonly date: GameDate; readonly kind: 'match' | 'deadline'; readonly labelKey: string } | null;
  readonly nextMatch: NextMatch | null;
  /** Pendências por item da barra lateral, só onde há ação a tomar. */
  readonly pending: Readonly<Record<string, number>>;
  readonly relations: Readonly<Record<RelationKey, number>> | null;
  readonly seasonOver: boolean;
  readonly window: WindowStatus;
}

export type ExpectationKey = 'title' | 'continental' | 'topHalf' | 'midTable' | 'survival';
export type DifficultyKey = 'easy' | 'normal' | 'hard' | 'veryHard';

export interface ClubOption extends ClubRef {
  readonly city: string;
  readonly state: string | null;
  readonly reputation: number;
  readonly stadium: string;
  readonly capacity: number;
  readonly squadLevel: number;
  readonly expectation: ExpectationKey;
  readonly difficulty: DifficultyKey;
  readonly transferBudget: Cents;
  readonly wageBudgetWeekly: Cents;
  readonly wageBillWeekly: Cents;
  readonly balance: Cents;
  readonly debt: Cents;
  readonly model: 'association' | 'saf';
}

export interface SquadRow {
  readonly id: string;
  readonly name: string;
  readonly positions: readonly Position[];
  readonly age: number;
  readonly nationality: string;
  readonly ability: number;
  /** Nível em estrelas (0,5 a 5), relativo à liga. */
  readonly stars: number;
  readonly potentialStars: number;
  readonly condition: number;
  readonly morale: number;
  readonly wageWeekly: Cents;
  readonly contractEnd: GameDate | null;
  readonly value: Cents;
  readonly apps: number;
  readonly goals: number;
  readonly assists: number;
  /** Média de notas × 10; null sem jogos. */
  readonly avgRating: number | null;
  readonly injury: Injury | null;
  readonly suspended: number;
}

export interface SquadView {
  readonly club: ClubRef;
  readonly coach: { readonly name: string; readonly formation: Formation } | null;
  readonly rows: readonly SquadRow[];
  readonly wageBillWeekly: Cents;
}

export interface PlayerView {
  readonly id: string;
  readonly name: string;
  readonly fullName: string;
  readonly positions: readonly Position[];
  readonly birthDate: GameDate;
  readonly age: number;
  readonly nationality: string;
  readonly foot: 'left' | 'right' | 'both';
  readonly club: ClubRef | null;
  /** Conhecimento do seu clube sobre o jogador (100 = tudo visível). */
  readonly knowledge: number;
  /** Faixas [mín, máx]; iguais quando o jogador é conhecido. */
  readonly attributes: Readonly<Record<AttributeKey, Range>>;
  /** Só com conhecimento a partir de 60. */
  readonly personality: Personality | null;
  readonly stars: Range;
  readonly potentialStars: Range;
  readonly grade: ScoutGrade | null;
  readonly condition: number;
  readonly morale: number;
  readonly value: Cents;
  readonly contract: { readonly wageWeekly: Cents; readonly endDate: GameDate; readonly releaseClause: Cents | null } | null;
  readonly injury: Injury | null;
  readonly suspended: number;
  readonly stats: SeasonStats;
  readonly recent: readonly { readonly fixtureId: string; readonly date: GameDate; readonly opponent: ClubRef; readonly rating: number; readonly minutes: number; readonly goals: number }[];
  readonly loan: { readonly parent: ClubRef; readonly until: GameDate } | null;
  readonly market: PlayerMarketInfo;
}

export type Range = readonly [number, number];

/** O que o seu clube pode fazer com o jogador agora. */
export interface PlayerMarketInfo {
  readonly own: boolean;
  readonly shortlisted: boolean;
  readonly listing: { readonly transfer: boolean; readonly loan: boolean } | null;
  /** Conversa aberta sobre este jogador. */
  readonly negotiationId: string | null;
  readonly scouting: { readonly until: GameDate } | null;
  /** Tipos de conversa que dá para abrir hoje. */
  readonly canStart: readonly ('transfer' | 'loan' | 'precontract' | 'free' | 'renewal')[];
  readonly releaseCost: Cents | null;
}

export interface StandingView {
  readonly position: number;
  readonly club: ClubRef;
  readonly played: number;
  readonly won: number;
  readonly drawn: number;
  readonly lost: number;
  readonly goalsFor: number;
  readonly goalsAgainst: number;
  readonly goalDifference: number;
  readonly points: number;
  readonly form: readonly ('W' | 'D' | 'L')[];
  readonly zone: 'title' | 'relegation' | null;
}

export interface CompetitionView {
  readonly id: string;
  readonly name: string;
  readonly shortName: string;
  readonly season: number;
  readonly rounds: number;
  readonly currentRound: number;
  readonly standings: readonly StandingView[];
}

export interface FixtureView {
  readonly id: string;
  readonly round: number;
  readonly date: GameDate;
  readonly home: ClubRef;
  readonly away: ClubRef;
  readonly score: Fixture['score'];
}

export interface MatchPlayerRef {
  readonly id: string;
  readonly name: string;
}

export interface MatchView {
  readonly fixture: FixtureView;
  readonly competitionShort: string;
  readonly report: MatchReport;
  readonly people: Readonly<Record<string, MatchPlayerRef>>;
  readonly stadium: string;
}

export interface CalendarDay {
  readonly date: GameDate;
  readonly fixtures: readonly FixtureView[];
}

export interface SearchHit {
  readonly kind: 'player' | 'club';
  readonly id: string;
  readonly label: string;
  readonly detail: string;
}

export interface MarketStatus {
  readonly window: WindowStatus;
  readonly transferBudget: Cents;
  readonly wageBudgetWeekly: Cents;
  readonly wageBillWeekly: Cents;
  readonly balance: Cents;
  readonly squadSize: number;
  readonly maxSquad: number;
  readonly minSquad: number;
  readonly missions: number;
  readonly maxMissions: number;
  readonly missionCost: Cents;
  readonly shortlist: number;
  readonly pendingOffers: number;
  readonly openNegotiations: number;
}

export interface MarketSearchParams {
  readonly text?: string;
  readonly position?: Position;
  readonly ageMin?: number;
  readonly ageMax?: number;
  readonly valueMax?: Cents;
  readonly wageMax?: Cents;
  readonly contractEndsBy?: GameDate;
  readonly nationality?: string;
  /** Um clube, ou 'free' para só livres. */
  readonly clubId?: string;
  /** Nível mínimo estimado (pelo meio da faixa). */
  readonly minStars?: number;
  readonly includeOwn?: boolean;
}

export interface MarketPlayerRow {
  readonly id: string;
  readonly name: string;
  readonly positions: readonly Position[];
  readonly age: number;
  readonly nationality: string;
  readonly club: ClubRef | null;
  readonly stars: Range;
  readonly potentialStars: Range;
  readonly knowledge: number;
  readonly value: Cents;
  readonly wageWeekly: Cents;
  readonly contractEnd: GameDate | null;
  readonly onLoan: boolean;
  readonly shortlisted: boolean;
  readonly negotiating: boolean;
  /** Nota do relatório do olheiro, quando há. */
  readonly grade?: ScoutGrade | null;
}

export interface MarketSearchResult {
  readonly rows: readonly MarketPlayerRow[];
  /** Total antes do limite de linhas. */
  readonly total: number;
}

export interface NegotiationSummary {
  readonly id: string;
  readonly player: { readonly id: string; readonly name: string; readonly positions: readonly Position[]; readonly age: number };
  readonly seller: ClubRef | null;
  readonly kind: DealKind;
  readonly stage: 'club' | 'player' | 'closed';
  readonly outcome: NegotiationOutcome | null;
  readonly startedOn: GameDate;
  readonly updatedOn: GameDate;
  /** A conversa espera uma ação sua. */
  readonly awaitingYou: boolean;
  readonly lastFee: Cents | null;
  readonly lastWage: Cents | null;
}

/** Humor do outro lado, sem revelar números. */
export type Mood = 'calm' | 'impatient' | 'irritated';

export interface NegotiationView extends NegotiationSummary {
  readonly roundsLeft: number;
  readonly sellerMood: Mood | null;
  readonly playerMood: Mood;
  readonly bid: Bid | null;
  readonly clubCounter: Bid | null;
  readonly agreed: Bid | null;
  readonly terms: Terms | null;
  readonly playerCounter: Terms | null;
  readonly log: readonly NegotiationLog[];
  readonly reference: {
    readonly value: Cents;
    readonly currentWage: Cents | null;
    readonly contractEnd: GameDate | null;
    readonly releaseClause: Cents | null;
    /** Salário de mercado para o seu clube (referência pública). */
    readonly marketWage: Cents;
    readonly stars: Range;
    /** Data em que o jogador chega (pré-contrato) ou volta (empréstimo). */
    readonly joinsOn: GameDate | null;
    readonly loanUntil: GameDate | null;
  };
  readonly budget: { readonly transfer: Cents; readonly wageRoom: Cents };
}

export interface OfferView {
  readonly id: string;
  readonly player: { readonly id: string; readonly name: string; readonly positions: readonly Position[]; readonly age: number; readonly value: Cents };
  readonly from: ClubRef;
  readonly kind: 'transfer' | 'loan';
  readonly bid: Bid;
  readonly receivedOn: GameDate;
  readonly expiresOn: GameDate;
  readonly status: OfferStatus;
}

export interface ContractRow {
  readonly id: string;
  readonly name: string;
  readonly positions: readonly Position[];
  readonly age: number;
  readonly stars: number;
  readonly morale: number;
  readonly wageWeekly: Cents;
  readonly endDate: GameDate | null;
  readonly horizon: ContractHorizon;
  readonly releaseClause: Cents | null;
  readonly value: Cents;
  readonly starts: number;
  readonly listing: { readonly transfer: boolean; readonly loan: boolean } | null;
  /** Emprestado a outro clube, ou recebido por empréstimo. */
  readonly loan: { readonly direction: 'out' | 'in'; readonly club: ClubRef; readonly until: GameDate } | null;
  readonly negotiationId: string | null;
  readonly releaseCost: Cents | null;
  /** Chegada combinada por pré-contrato (ainda não está no elenco). */
  readonly incoming: GameDate | null;
}

export interface TransferView {
  readonly date: GameDate;
  readonly player: { readonly id: string; readonly name: string };
  readonly from: ClubRef | null;
  readonly to: ClubRef | null;
  readonly kind: TransferRecord['kind'];
  readonly fee: Cents;
}

export interface ScoutingView {
  readonly missions: readonly { readonly player: { readonly id: string; readonly name: string; readonly positions: readonly Position[] }; readonly club: ClubRef | null; readonly startedOn: GameDate; readonly until: GameDate }[];
  readonly reports: readonly MarketPlayerRow[];
  readonly maxMissions: number;
  readonly missionCost: Cents;
  readonly missionDays: number;
}

export interface QueryMap {
  summary: { readonly params: object; readonly result: ShellSummary };
  clubOptions: { readonly params: object; readonly result: readonly ClubOption[] };
  squad: { readonly params: { readonly clubId?: string }; readonly result: SquadView | null };
  player: { readonly params: { readonly playerId: string }; readonly result: PlayerView | null };
  competition: { readonly params: { readonly competitionId?: string }; readonly result: CompetitionView | null };
  fixtures: { readonly params: { readonly competitionId?: string; readonly clubId?: string }; readonly result: readonly FixtureView[] };
  match: { readonly params: { readonly fixtureId: string }; readonly result: MatchView | null };
  calendar: { readonly params: { readonly from: GameDate; readonly to: GameDate }; readonly result: readonly CalendarDay[] };
  search: { readonly params: { readonly text: string }; readonly result: readonly SearchHit[] };
  marketStatus: { readonly params: object; readonly result: MarketStatus | null };
  marketSearch: { readonly params: MarketSearchParams; readonly result: MarketSearchResult };
  shortlist: { readonly params: object; readonly result: readonly MarketPlayerRow[] };
  negotiations: { readonly params: object; readonly result: readonly NegotiationSummary[] };
  negotiation: { readonly params: { readonly negotiationId: string }; readonly result: NegotiationView | null };
  offers: { readonly params: object; readonly result: readonly OfferView[] };
  contracts: { readonly params: object; readonly result: readonly ContractRow[] };
  transfers: { readonly params: { readonly clubId?: string; readonly limit?: number }; readonly result: readonly TransferView[] };
  scouting: { readonly params: object; readonly result: ScoutingView };
}

export type QueryType = keyof QueryMap;
export type QueryParams<K extends QueryType> = QueryMap[K]['params'];
export type QueryResult<K extends QueryType> = QueryMap[K]['result'];
