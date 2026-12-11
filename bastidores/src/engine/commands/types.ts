import type { GameDate } from '../core/gameDate';
import type { Cents } from '../core/money';
import type { Formation, Position, Attributes, Personality } from '../data/schemas';
import type { Fixture, Injury, MatchReport, RelationKey, SeasonStats } from '../state/world';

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
  | 'unknownClub';

export interface EngineError {
  readonly code: EngineErrorCode;
}

export type DomainEvent =
  | { readonly type: 'advanced'; readonly from: GameDate; readonly to: GameDate }
  | { readonly type: 'matchPlayed'; readonly fixtureId: string; readonly involvesCareerClub: boolean }
  | { readonly type: 'jobTaken'; readonly clubId: string };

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
  readonly attributes: Attributes;
  readonly personality: Personality;
  readonly stars: number;
  readonly potentialStars: number;
  readonly condition: number;
  readonly morale: number;
  readonly value: Cents;
  readonly contract: { readonly wageWeekly: Cents; readonly endDate: GameDate; readonly releaseClause: Cents | null } | null;
  readonly injury: Injury | null;
  readonly suspended: number;
  readonly stats: SeasonStats;
  readonly recent: readonly { readonly fixtureId: string; readonly date: GameDate; readonly opponent: ClubRef; readonly rating: number; readonly minutes: number; readonly goals: number }[];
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
}

export type QueryType = keyof QueryMap;
export type QueryParams<K extends QueryType> = QueryMap[K]['params'];
export type QueryResult<K extends QueryType> = QueryMap[K]['result'];
