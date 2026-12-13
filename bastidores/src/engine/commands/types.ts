import type { GameDate } from '../core/gameDate';
import type { Cents } from '../core/money';
import type { AttributeKey, Formation, Position, Personality } from '../data/schemas';
import type { ContractHorizon } from '../market/contracts';
import type { ScoutGrade } from '../market/scouting';
import type { WindowStatus } from '../market/windows';
import type { StaffArea } from '../people/staff';
import type {
  Bid,
  CoachStyle,
  DealKind,
  EffectTarget,
  MeetingTopic,
  Message,
  MessageParams,
  RequestKind,
  RequestStatus,
  StaffRole,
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
  IncomeKind,
  ExpenseKind,
  SponsorSlot,
  ApprovalKind,
  BoardGoalKind,
  FacilityKind,
  FanExpectationKind,
  FanGroup,
  Journalist,
  NewsKind,
  PresidentProfile,
  SocialPost,
  WorkKind,
  Background,
  CourseId,
  DirectorAttribute,
  LeaveReason,
  ApplicationStatus,
  JobOfferStatus,
} from '../state/world';

export type { Bid, DealKind, Terms, NegotiationOutcome, OfferStatus, ContractHorizon, ScoutGrade, WindowStatus, StaffArea };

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
  /** Marca uma mensagem como lida; sem id, todas. */
  markRead: { readonly messageId?: string };
  /** Marca reunião com o técnico (cobrar, apoiar, ouvir). */
  requestMeeting: { readonly topic: 'coachCheckIn' };
  /** Escolhe uma resposta numa reunião ou entrevista. */
  chooseOption: { readonly meetingId: string; readonly option: string };
  /** Responde a um pedido do técnico. */
  respondRequest: { readonly requestId: string; readonly action: 'accept' | 'refuse' };
  /** Demite o técnico pagando a multa; o interino é o auxiliar ou o técnico da base. */
  fireCoach: { readonly interim: 'assistant' | 'youth' };
  /** Entrevista um candidato a técnico (só com interino no cargo). */
  startInterview: { readonly coachId: string };
  /** Contrata o técnico entrevistado. */
  hireCoach: { readonly coachId: string; readonly wageWeekly: Cents; readonly years: number };
  hireStaff: { readonly staffId: string; readonly years: number };
  fireStaff: { readonly staffId: string };
  /** Preços médios de ingresso, mensalidade do sócio e camisa (só os informados mudam). */
  setPrices: { readonly ticket?: Cents; readonly membership?: Cents; readonly shirt?: Cents };
  /** Remaneja orçamento: `toWage` recebe valor de transferências; `toTransfer`, valor semanal da folha. */
  reallocateBudget: { readonly direction: 'toWage' | 'toTransfer'; readonly amount: Cents };
  takeLoan: { readonly amount: Cents; readonly months: number };
  repayLoan: { readonly loanId: string };
  /** Antecipa as cotas de TV ou de patrocínio que faltam no ano, com desconto. */
  advanceRevenue: { readonly source: 'tv' | 'sponsor' };
  acceptSponsor: { readonly offerId: string };
  /** Pede 10% a mais: a marca topa ou desiste. */
  counterSponsor: { readonly offerId: string };
  rejectSponsor: { readonly offerId: string };
  // Fase 6 · clube vivo
  /** Começa uma obra (subir um nível ou ampliar o estádio); acima de um valor, o conselho decide. */
  startWork: { readonly kind: WorkKind };
  /** Assina o primeiro contrato profissional de um jovem da base. */
  promoteYouth: { readonly youthId: string };
  releaseYouth: { readonly youthId: string };
  /** Apoio público numa eleição (nulo = neutro). Só uma vez por campanha. */
  supportCandidate: { readonly candidateId: string | null };
  /** "Here we go": anuncia nas redes uma contratação recente. */
  announceSigning: { readonly playerId: string };
  /** Candidatura a uma vaga aberta (Fase 7). */
  applyJob: { readonly clubId: string };
  /** Resposta à pergunta atual da entrevista. */
  answerInterview: { readonly applicationId: string; readonly answer: string };
  withdrawApplication: { readonly applicationId: string };
  respondJobOffer: { readonly offerId: string; readonly accept: boolean };
  /** Pedir demissão do clube atual. */
  resign: object;
  startCourse: { readonly courseId: CourseId };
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
  | 'offerClosed'
  | 'unknownMessage'
  | 'unknownMeeting'
  | 'meetingClosed'
  | 'meetingOpen'
  | 'invalidOption'
  | 'noCoach'
  | 'coachIsInterim'
  | 'noAssistant'
  | 'coachInPlace'
  | 'unknownCoach'
  | 'interviewRequired'
  | 'wageTooLow'
  | 'unknownRequest'
  | 'requestClosed'
  | 'unknownStaff'
  | 'roleFilled'
  | 'staffRefused'
  | 'notOwnStaff'
  | 'alreadyCountered'
  | 'invalidPrice'
  | 'invalidAmount'
  | 'loanRefused'
  | 'unknownLoan'
  | 'notEnoughCash'
  | 'advanceUnavailable'
  | 'transferBan'
  | 'boardRejected'
  | 'maxWorks'
  | 'workInProgress'
  | 'maxLevel'
  | 'unknownYouth'
  | 'tooYoung'
  | 'noCampaign'
  | 'unknownCandidate'
  | 'alreadyDecided'
  | 'notAnnounceable'
  | 'reputationTooLow'
  | 'applyInstead'
  | 'noVacancy'
  | 'alreadyApplied'
  | 'tooManyApplications'
  | 'recentlyLeft'
  | 'unknownApplication'
  | 'applicationClosed'
  | 'unknownJobOffer'
  | 'courseDone'
  | 'courseActive'
  | 'unknownCourse'
  | 'invalidDirector';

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
  | { readonly type: 'windowClosing'; readonly date: GameDate }
  | { readonly type: 'message'; readonly messageId: string; readonly important: boolean }
  | { readonly type: 'meetingOpened'; readonly meetingId: string }
  | { readonly type: 'meetingResolved'; readonly meetingId: string }
  | { readonly type: 'requestUpdated'; readonly requestId: string }
  | { readonly type: 'coachChanged'; readonly clubId: string; readonly coachId: string }
  | { readonly type: 'staffChanged'; readonly staffId: string }
  | { readonly type: 'directorFired'; readonly clubId: string }
  | { readonly type: 'sponsorSigned'; readonly slot: SponsorSlot }
  | { readonly type: 'sponsorCountered'; readonly offerId: string; readonly accepted: boolean }
  | { readonly type: 'loanTaken'; readonly loanId: string }
  | { readonly type: 'newsPublished'; readonly newsId: string }
  | { readonly type: 'boardDecision'; readonly kind: ApprovalKind; readonly approved: boolean }
  | { readonly type: 'workStarted'; readonly workId: string }
  | { readonly type: 'workCompleted'; readonly workId: string }
  | { readonly type: 'youthPromoted'; readonly playerId: string }
  | { readonly type: 'electionHeld'; readonly incumbentWon: boolean }
  | { readonly type: 'announced'; readonly playerId: string; readonly likes: number; readonly income: Cents }
  | { readonly type: 'seasonStarted'; readonly nation: string; readonly season: number }
  | { readonly type: 'jobOffered'; readonly offerId: string }
  | { readonly type: 'directorLeft'; readonly clubId: string; readonly reason: LeaveReason }
  | { readonly type: 'attributeUp'; readonly attribute: DirectorAttribute };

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
  /** Temporada da liga atravessa o ano (Europa: 2027/28). */
  readonly crossesYear: boolean;
  /** Onde a carreira começou: filtra a escolha de clube. */
  readonly region: 'bra' | 'eur';
  readonly career: { readonly startDate: GameDate; readonly daysPlayed: number };
  readonly club: ClubRef | null;
  /** Próximo compromisso (jogo, prazo); null quando não há nada marcado. */
  readonly nextCommitment: { readonly date: GameDate; readonly kind: 'match' | 'deadline'; readonly labelKey: string } | null;
  readonly nextMatch: NextMatch | null;
  /** Pendências por item da barra lateral, só onde há ação a tomar. */
  readonly pending: Readonly<Record<string, number>>;
  readonly relations: Readonly<Record<RelationKey, number>> | null;
  /** Meta da temporada no clube atual. */
  readonly goal: { readonly expectation: ExpectationKey; readonly position: number } | null;
  readonly seasonOver: boolean;
  readonly window: WindowStatus;
  /** Diretor (Fase 7): nome, reputação e se ainda escolhe o primeiro clube. */
  readonly director: { readonly name: string; readonly reputation: number; readonly firstJob: boolean; readonly jobOffers: number };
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
  readonly nation: string;
  /** Liga em que o clube joga. */
  readonly leagueId: string;
  readonly leagueName: string;
  readonly tier: number;
  /** A reputação do diretor alcança o clube (GDD 3.3). */
  readonly available: boolean;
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
  readonly agent: { readonly id: string; readonly name: string } | null;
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
  readonly zone: 'title' | 'promotion' | 'relegation' | null;
}

export interface CupRoundView {
  readonly round: number;
  /** Chave i18n em `cup.round.*` (final, semi, quarter, last16…). */
  readonly key: string;
  /** Data marcada da fase (os jogos só existem depois do sorteio). */
  readonly date: GameDate;
  readonly fixtures: readonly FixtureView[];
}

export interface CompetitionView {
  readonly id: string;
  readonly name: string;
  readonly shortName: string;
  readonly type: 'league' | 'cup';
  readonly season: number;
  /** Temporada europeia (2027/28). */
  readonly crossesYear: boolean;
  readonly rounds: number;
  readonly currentRound: number;
  readonly standings: readonly StandingView[];
  /** Copas: fases com jogos, folgas e campeão. */
  readonly cupRounds: readonly CupRoundView[];
  readonly byes: readonly ClubRef[];
  readonly champion: ClubRef | null;
}

/** Item do seletor de competições. */
export interface CompetitionRef {
  readonly id: string;
  readonly name: string;
  readonly shortName: string;
  readonly nation: string;
  readonly type: 'league' | 'cup';
  readonly tier: number;
  readonly season: number;
  readonly crossesYear: boolean;
  /** O clube do diretor disputa esta competição. */
  readonly mine: boolean;
}

export interface FixtureView {
  readonly id: string;
  readonly round: number;
  readonly date: GameDate;
  readonly home: ClubRef;
  readonly away: ClubRef;
  readonly score: Fixture['score'];
  readonly penalties: readonly [number, number] | null;
  /** Súmula guardada (só nas competições do clube do diretor). */
  readonly hasReport: boolean;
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
  /** Agente do jogador e comissão (pontos percentuais sobre taxa e 1º ano de salário). */
  readonly agent: { readonly id: string; readonly name: string; readonly commissionPct: number } | null;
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

// ------------------------------------------------------------------ pessoas

export interface RelationView {
  readonly key: RelationKey;
  readonly value: number;
  /** 0 = hostil, 1 = frio, 2 = neutro, 3 = cordial, 4 = aliado. */
  readonly band: 0 | 1 | 2 | 3 | 4;
  /** Variação desde `since` (primeira foto semanal guardada). */
  readonly delta: number;
  readonly since: GameDate | null;
  /** Valores semanais (até 8) e o atual por último. */
  readonly history: readonly number[];
  /** O que quer agora (chave em `relations.want.<relação>.<key>`). */
  readonly want: { readonly key: string; readonly params: MessageParams } | null;
  /** Por que mudou por último (chave em `relations.reasons.<reason>`). */
  readonly why: { readonly reason: string; readonly params: MessageParams; readonly delta: number; readonly date: GameDate } | null;
}

export interface MessageView extends Message {
  /** Reunião ou pedido ligado ainda espera resposta. */
  readonly open: boolean;
}

export interface CoachCard {
  readonly id: string;
  readonly name: string;
  readonly age: number;
  readonly nationality: string;
  readonly club: ClubRef | null;
  readonly reputation: number;
  readonly quality: number;
  readonly youthFocus: number;
  readonly temperament: number;
  readonly rigidity: number;
  readonly style: CoachStyle;
  readonly formation: Formation;
  readonly contract: { readonly wageWeekly: Cents; readonly endDate: GameDate } | null;
  readonly interim: boolean;
  /** Salário que pede para assinar. */
  readonly demand: Cents;
  /** Multa para tirá-lo do clube atual. */
  readonly buyout: Cents;
}

export interface MeetingView {
  readonly id: string;
  readonly topic: MeetingTopic;
  readonly speaker: 'coach' | 'president' | 'player' | 'agent' | 'press';
  readonly speakerName: string | null;
  readonly playerName: string | null;
  readonly step: number;
  readonly steps: number;
  /** Respostas possíveis na etapa atual. */
  readonly options: readonly string[];
  readonly status: 'open' | 'done' | 'expired';
  readonly answers: readonly string[];
  readonly effects: readonly { readonly target: EffectTarget; readonly delta: number }[];
  readonly outcome: string | null;
  readonly expiresOn: GameDate;
  readonly interview: { readonly coach: CoachCard; readonly accepted: boolean | null; readonly demand: Cents } | null;
}

export interface RequestView {
  readonly id: string;
  readonly kind: RequestKind;
  readonly status: RequestStatus;
  readonly createdOn: GameDate;
  readonly deadline: GameDate;
  readonly params: MessageParams;
  readonly playerId: string | null;
}

export interface StaffView {
  readonly id: string;
  readonly name: string;
  readonly age: number;
  readonly nationality: string;
  readonly role: StaffRole;
  readonly level: number;
  readonly reputation: number;
  readonly wageWeekly: Cents | null;
  readonly contractEnd: GameDate | null;
  readonly demand: Cents;
  readonly wouldJoin: boolean;
  /** Custo para dispensar agora. */
  readonly releaseCost: Cents;
}

export interface StaffSlot {
  readonly role: StaffRole;
  readonly area: StaffArea;
  readonly holder: StaffView | null;
  /** Efeito no jogo, na unidade do cargo (ver `staff.impact.<role>`). */
  readonly impact: number;
}

export interface StaffOverview {
  readonly areas: readonly { readonly area: StaffArea; readonly slots: readonly StaffSlot[] }[];
  readonly wageBillWeekly: Cents;
}

export interface CoachOverview {
  readonly coach: CoachCard | null;
  readonly trust: RelationView | null;
  readonly requests: readonly RequestView[];
  readonly technical: readonly StaffSlot[];
  readonly canMeet: boolean;
  readonly nextMeetingOn: GameDate | null;
  readonly openMeetingId: string | null;
  readonly releaseCost: Cents;
  readonly hasAssistant: boolean;
  readonly interview: {
    readonly coach: CoachCard;
    readonly meetingId: string;
    readonly meetingOpen: boolean;
    readonly accepted: boolean | null;
    readonly demand: Cents;
    readonly until: GameDate;
  } | null;
  readonly ultimatum: { readonly matches: number; readonly points: number; readonly ofMatches: number; readonly needed: number } | null;
}

export interface AgentView {
  readonly id: string;
  readonly name: string;
  readonly nationality: string;
  readonly size: 'small' | 'medium' | 'large';
  readonly reputation: number;
  readonly relation: number;
  readonly band: 0 | 1 | 2 | 3 | 4;
  readonly commissionPct: number;
  readonly clients: readonly {
    readonly id: string;
    readonly name: string;
    readonly positions: readonly Position[];
    readonly age: number;
    readonly club: ClubRef | null;
    readonly stars: Range;
  }[];
  readonly clientCount: number;
}

// --------------------------------------------------------------- finanças

export interface AdvanceQuote {
  readonly months: number;
  readonly gross: Cents;
  readonly net: Cents;
  readonly discountPct: number;
}

export interface LoanView {
  readonly id: string;
  readonly kind: 'legacy' | 'bank';
  readonly principal: Cents;
  readonly outstanding: Cents;
  readonly monthlyPayment: Cents;
  readonly annualRatePct: number;
  readonly endDate: GameDate;
}

export interface FinanceOverview {
  readonly balance: Cents;
  /** Saldo previsto no fim de cada um dos próximos 12 meses. */
  readonly projection: readonly { readonly month: number; readonly balance: Cents }[];
  readonly wages: { readonly weekly: Cents; readonly annual: Cents; readonly revenue: Cents; readonly ratio: number; readonly alert: boolean };
  readonly debt: {
    readonly total: Cents;
    readonly loans: Cents;
    readonly overdue: Cents;
    readonly arrears: Cents;
    readonly next: { readonly date: GameDate; readonly amount: Cents; readonly kind: 'loan' | 'installment' } | null;
  };
  /** Receitas e despesas dos últimos 12 meses (o atual por último). */
  readonly months: readonly { readonly month: number; readonly income: Cents; readonly expense: Cents }[];
  readonly season: {
    readonly year: number;
    readonly income: Readonly<Record<IncomeKind, Cents>>;
    readonly expense: Readonly<Record<ExpenseKind, Cents>>;
    readonly totalIncome: Cents;
    readonly totalExpense: Cents;
  };
  readonly budget: { readonly transfer: Cents; readonly wageWeekly: Cents; readonly wageBillWeekly: Cents; readonly weeks: number; readonly saleSharePct: number };
  readonly loans: readonly LoanView[];
  readonly loanTerms: { readonly maxAmount: Cents; readonly minAmount: Cents; readonly annualRatePct: number; readonly months: readonly number[] };
  readonly advances: { readonly tv: AdvanceQuote | null; readonly sponsor: AdvanceQuote | null };
  readonly prices: {
    readonly ticket: Cents;
    readonly membership: Cents;
    readonly shirt: Cents;
    readonly reference: { readonly ticket: Cents; readonly membership: Cents; readonly shirt: Cents };
    readonly bounds: { readonly ticket: readonly [Cents, Cents]; readonly membership: readonly [Cents, Cents]; readonly shirt: readonly [Cents, Cents] };
    readonly attendanceAvg: number | null;
    readonly expectedAttendance: number;
    readonly capacity: number;
    readonly members: number;
    readonly shirtsMonthly: number;
    readonly royaltyPct: number;
  };
  readonly ffp: {
    readonly regime: 'bra' | 'uefa' | 'eng';
    readonly status: 'ok' | 'warning' | 'breach';
    readonly arrearsDays: number;
    readonly overdueDays: number;
    readonly squadCostRatio: number | null;
    readonly losses: Cents;
  };
  readonly restrictions: {
    readonly transferBan: { readonly since: GameDate; readonly reason: 'overdue' | 'ffp' } | null;
    readonly garnishPct: number;
    readonly overdue: readonly { readonly to: ClubRef; readonly amount: Cents; readonly since: GameDate }[];
  };
}

export interface SponsorDeal {
  readonly brand: string;
  readonly annualValue: Cents;
  readonly startDate: GameDate;
  readonly endDate: GameDate;
  readonly bonus: { readonly position: number; readonly amount: Cents } | null;
  readonly royaltyPct: number;
}

export interface SponsorOfferView extends SponsorDeal {
  readonly id: string;
  readonly years: number;
  readonly expiresOn: GameDate;
  readonly countered: boolean;
}

export interface SponsorsView {
  readonly slots: readonly {
    readonly slot: SponsorSlot;
    readonly contract: (SponsorDeal & { readonly endingSoon: boolean }) | null;
    /** Contrato que já começa depois do atual. */
    readonly next: SponsorDeal | null;
    readonly offers: readonly SponsorOfferView[];
    readonly reference: Cents;
  }[];
  readonly annualTotal: Cents;
  readonly shirtsMonthly: number;
}

export interface LoanQuote {
  readonly amount: Cents;
  readonly months: number;
  readonly annualRatePct: number;
  readonly monthlyPayment: Cents;
  readonly totalInterest: Cents;
  readonly allowed: boolean;
}

// ------------------------------------------------------------ clube vivo

export interface JournalistView extends Journalist {
  readonly name: string;
}

export interface NewsItemView {
  readonly id: string;
  readonly date: GameDate;
  readonly kind: NewsKind;
  readonly key: string;
  readonly params: MessageParams;
  readonly journalist: JournalistView | null;
  readonly playerId: string | null;
}

export type SocialPostView = SocialPost;

export interface AnnounceableSigning {
  readonly playerId: string;
  readonly name: string;
  readonly position: Position;
  readonly stars: number;
  readonly arrived: GameDate;
}

export interface NewsView {
  readonly items: readonly NewsItemView[];
  readonly feed: readonly SocialPostView[];
  readonly publicRep: number;
  readonly publicBand: 0 | 1 | 2 | 3 | 4;
  readonly journalists: readonly JournalistView[];
  readonly announceable: readonly AnnounceableSigning[];
}

export interface YouthRow {
  readonly id: string;
  readonly name: string;
  readonly age: number;
  readonly nationality: string;
  readonly position: Position;
  readonly stars: number;
  readonly potentialStars: number;
  readonly professionalism: number;
  readonly intake: number;
  readonly highlight: boolean;
  readonly watchedBy: ClubRef | null;
  readonly canPromote: boolean;
}

export interface AcademyView {
  readonly youths: readonly YouthRow[];
  readonly level: number;
  readonly nextIntake: GameDate;
  /** Copinha (só no Brasil): próxima data e último resultado. */
  readonly showcase: { readonly date: GameDate | null; readonly last: { readonly season: number; readonly stage: number } | null };
  readonly promoted: readonly { readonly playerId: string; readonly name: string; readonly date: GameDate; readonly apps: number }[];
  readonly lost: readonly { readonly name: string; readonly club: ClubRef; readonly date: GameDate }[];
  readonly squadSize: number;
  readonly maxSquad: number;
  readonly proAge: number;
}

export interface WorkView {
  readonly id: string;
  readonly kind: WorkKind;
  readonly startedOn: GameDate;
  readonly endsOn: GameDate;
  readonly totalCost: Cents;
  readonly monthlyCost: Cents;
  readonly paidMonths: number;
  readonly months: number;
  readonly seats: number;
  /** 0 a 1. */
  readonly progress: number;
}

export interface WorkQuoteView {
  readonly kind: WorkKind;
  readonly toLevel: number;
  readonly totalCost: Cents;
  readonly months: number;
  readonly seats: number;
  readonly needsApproval: boolean;
  /** Motivo de não poder começar agora (código de erro), ou nulo. */
  readonly blocked: EngineErrorCode | null;
}

export interface FacilityRow {
  readonly kind: FacilityKind;
  readonly level: number;
  /** Efeito em % sobre o normal (ex.: +15 = 15% mais evolução). */
  readonly effectPct: number;
  readonly work: WorkView | null;
  readonly quote: WorkQuoteView | null;
}

export interface FacilitiesView {
  readonly rows: readonly FacilityRow[];
  readonly stadium: { readonly name: string; readonly capacity: number; readonly averageAttendance: number | null };
  readonly expansion: { readonly work: WorkView | null; readonly quote: WorkQuoteView | null };
  readonly works: readonly WorkView[];
  readonly maxWorks: number;
  readonly balance: Cents;
}

export interface BoardGoalView {
  readonly kind: BoardGoalKind;
  readonly target: number;
  /** Andamento atual na mesma unidade do alvo. */
  readonly progress: number;
  readonly status: 'open' | 'met' | 'missed';
  readonly subject: FacilityKind | null;
}

export interface CandidateView {
  readonly id: string;
  readonly name: string;
  readonly profile: PresidentProfile;
  readonly incumbent: boolean;
}

export interface BoardView {
  readonly president: { readonly name: string; readonly profile: PresidentProfile; readonly since: GameDate };
  readonly model: 'association' | 'saf';
  readonly situationPct: number;
  readonly autonomyCut: boolean;
  readonly required: { readonly expectation: ExpectationKey; readonly position: number; readonly current: number | null } | null;
  readonly desired: readonly BoardGoalView[];
  readonly election: { readonly date: GameDate; readonly campaign: { readonly candidates: readonly CandidateView[]; readonly supported: string | null } | null } | null;
  readonly approvals: readonly { readonly date: GameDate; readonly kind: ApprovalKind; readonly amount: Cents; readonly approved: boolean }[];
  readonly thresholds: { readonly transfer: Cents; readonly work: Cents };
}

export interface FansView {
  readonly groups: readonly { readonly group: FanGroup; readonly pct: number }[];
  readonly mood: number;
  readonly band: 0 | 1 | 2 | 3 | 4;
  readonly expectations: readonly { readonly kind: FanExpectationKind; readonly status: 'open' | 'met' | 'broken'; readonly subject: string | null }[];
  readonly rivals: readonly { readonly club: ClubRef; readonly last: FixtureView | null }[];
  readonly members: number;
  readonly fanBaseThousands: number;
  readonly averageAttendance: number | null;
  readonly capacity: number;
  readonly lastProtest: GameDate | null;
  readonly protestRisk: boolean;
}

// ------------------------------------------------------------ carreira (Fase 7)

export interface DirectorAttributeView {
  readonly key: DirectorAttribute;
  readonly value: number;
  readonly xp: number;
  readonly next: number;
}

export interface StintView {
  readonly club: ClubRef;
  readonly from: GameDate;
  readonly to: GameDate | null;
  readonly reason: LeaveReason | null;
  readonly seasons: readonly { readonly season: number; readonly competition: string; readonly position: number; readonly target: number }[];
  readonly honours: readonly { readonly kind: 'league' | 'cup' | 'promotion' | 'relegation'; readonly competition: string; readonly season: number }[];
}

export interface CourseView {
  readonly id: CourseId;
  readonly gains: readonly { readonly attribute: DirectorAttribute; readonly points: number }[];
  readonly cost: Cents;
  readonly days: number;
  readonly minReputation: number;
  readonly status: 'available' | 'done' | 'active' | 'locked' | 'tooExpensive' | 'busy';
  readonly endsOn: GameDate | null;
}

export interface ProfileView {
  readonly firstName: string;
  readonly lastName: string;
  readonly nickname: string | null;
  readonly age: number;
  readonly birthDate: GameDate;
  readonly nationality: string;
  readonly background: Background;
  readonly reputation: number;
  readonly publicRep: number;
  /** Maior reputação de clube que aceita o diretor. */
  readonly reachRep: number;
  readonly ignoreReputation: boolean;
  readonly attributes: readonly DirectorAttributeView[];
  readonly savings: Cents;
  readonly club: ClubRef | null;
  readonly contract: { readonly wageWeekly: Cents; readonly endDate: GameDate } | null;
  readonly history: readonly StintView[];
  readonly courses: readonly CourseView[];
  readonly titles: number;
}

export interface VacancyView {
  readonly club: ClubRef;
  readonly leagueName: string;
  readonly tier: number;
  readonly reputation: number;
  readonly presidentProfile: PresidentProfile;
  readonly wageWeekly: Cents;
  readonly closesOn: GameDate;
  readonly canApply: boolean;
  readonly blocked: EngineErrorCode | null;
}

export interface ApplicationView {
  readonly id: string;
  readonly club: ClubRef;
  readonly status: ApplicationStatus;
  readonly createdOn: GameDate;
  readonly decideOn: GameDate | null;
  /** Pergunta atual (só durante a entrevista). */
  readonly question: string | null;
  readonly step: number;
  readonly steps: number;
  readonly options: readonly string[];
  readonly presidentProfile: PresidentProfile;
}

export interface JobOfferView {
  readonly id: string;
  readonly club: ClubRef;
  readonly leagueName: string;
  readonly reputation: number;
  readonly wageWeekly: Cents;
  readonly years: number;
  readonly expiresOn: GameDate;
  readonly approach: boolean;
  readonly status: JobOfferStatus;
}

export interface JobsView {
  readonly vacancies: readonly VacancyView[];
  readonly applications: readonly ApplicationView[];
  readonly offers: readonly JobOfferView[];
  readonly maxApplications: number;
}

export interface QueryMap {
  summary: { readonly params: object; readonly result: ShellSummary };
  clubOptions: { readonly params: object; readonly result: readonly ClubOption[] };
  squad: { readonly params: { readonly clubId?: string }; readonly result: SquadView | null };
  player: { readonly params: { readonly playerId: string }; readonly result: PlayerView | null };
  competition: { readonly params: { readonly competitionId?: string }; readonly result: CompetitionView | null };
  competitions: { readonly params: object; readonly result: readonly CompetitionRef[] };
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
  inbox: { readonly params: object; readonly result: readonly MessageView[] };
  meeting: { readonly params: { readonly meetingId: string }; readonly result: MeetingView | null };
  relations: { readonly params: object; readonly result: readonly RelationView[] };
  coachOverview: { readonly params: object; readonly result: CoachOverview | null };
  coachCandidates: { readonly params: object; readonly result: readonly CoachCard[] };
  staff: { readonly params: object; readonly result: StaffOverview | null };
  staffCandidates: { readonly params: { readonly role: StaffRole }; readonly result: readonly StaffView[] };
  agent: { readonly params: { readonly agentId: string }; readonly result: AgentView | null };
  financeOverview: { readonly params: object; readonly result: FinanceOverview | null };
  sponsors: { readonly params: object; readonly result: SponsorsView | null };
  loanQuote: { readonly params: { readonly amount: Cents; readonly months: number }; readonly result: LoanQuote | null };
  news: { readonly params: { readonly limit?: number }; readonly result: NewsView | null };
  academy: { readonly params: object; readonly result: AcademyView | null };
  facilities: { readonly params: object; readonly result: FacilitiesView | null };
  board: { readonly params: object; readonly result: BoardView | null };
  fans: { readonly params: object; readonly result: FansView | null };
  profile: { readonly params: object; readonly result: ProfileView };
  jobs: { readonly params: object; readonly result: JobsView };
}

export type QueryType = keyof QueryMap;
export type QueryParams<K extends QueryType> = QueryMap[K]['params'];
export type QueryResult<K extends QueryType> = QueryMap[K]['result'];
