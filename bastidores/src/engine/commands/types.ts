import type { GameDate } from '../core/gameDate';

/**
 * Comandos e consultas tipados: a única forma de a interface falar com o
 * motor. Códigos de erro e de evento são chaves, nunca texto: a interface
 * traduz tudo via i18n.
 */
export interface CommandMap {
  /** Avança N dias de jogo (1 a 366), parando em eventos obrigatórios. */
  advanceDays: { readonly days: number };
  /** Avança até o próximo evento que pede atenção. */
  continue: object;
}

export type CommandType = keyof CommandMap;
export type Command = { [K in CommandType]: { readonly type: K } & CommandMap[K] }[CommandType];

export type EngineErrorCode = 'invalidDays' | 'noCareer' | 'saveNotFound' | 'saveCorrupted' | 'saveTooNew';

export interface EngineError {
  readonly code: EngineErrorCode;
}

export type DomainEvent = { readonly type: 'dayAdvanced'; readonly date: GameDate };

export type CommandResult =
  | { readonly ok: true; readonly events: readonly DomainEvent[] }
  | { readonly ok: false; readonly error: EngineError };

/** Resumo que a moldura (barra superior e lateral) precisa a todo momento. */
export interface ShellSummary {
  readonly date: GameDate;
  readonly career: { readonly startDate: GameDate; readonly daysPlayed: number };
  readonly club: { readonly id: string; readonly name: string; readonly shortName: string; readonly primaryColor: string } | null;
  /** Próximo compromisso (jogo, prazo); null quando não há nada marcado. */
  readonly nextCommitment: { readonly date: GameDate; readonly kind: 'match' | 'deadline'; readonly labelKey: string } | null;
  /** Pendências por item da barra lateral, só onde há ação a tomar. */
  readonly pending: Readonly<Record<string, number>>;
}

export interface QueryMap {
  summary: { readonly params: object; readonly result: ShellSummary };
}

export type QueryType = keyof QueryMap;
export type Query = { [K in QueryType]: { readonly type: K } & QueryMap[K]['params'] }[QueryType];
export type QueryResult<K extends QueryType> = QueryMap[K]['result'];
