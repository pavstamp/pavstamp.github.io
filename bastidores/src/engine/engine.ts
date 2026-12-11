import { addDays, gameDate, type GameDate } from './core/gameDate';
import { Rng } from './core/rng';
import type { Command, CommandResult, DomainEvent, QueryMap, QueryType, ShellSummary } from './commands/types';
import type { WorldState } from './state/world';

export const MAX_ADVANCE_DAYS = 366;
/** Início padrão para carreiras no Brasil (GDD 3.2): 2 de janeiro. */
export const DEFAULT_START = { month: 1, day: 2 } as const;

export interface NewWorldOptions {
  readonly seed: string;
  readonly startYear: number;
}

export function createWorld({ seed, startYear }: NewWorldOptions): WorldState {
  const rng = Rng.fromSeed(seed);
  const start = gameDate(startYear, DEFAULT_START.month, DEFAULT_START.day);
  return {
    seed,
    rng: rng.state,
    date: start,
    startDate: start,
    career: { clubId: null, daysPlayed: 0 },
  };
}

/**
 * Motor do jogo. TypeScript puro: não conhece React, DOM, IndexedDB nem o
 * Worker. Recebe comandos, muda o estado e devolve eventos.
 */
export class Engine {
  private world: WorldState;
  private rng: Rng;

  constructor(world: WorldState) {
    this.world = structuredClone(world);
    this.rng = new Rng(this.world.rng);
  }

  /** Cópia do estado atual, pronta para o save. */
  snapshot(): WorldState {
    this.world.rng = this.rng.state;
    return structuredClone(this.world);
  }

  get date(): GameDate {
    return this.world.date;
  }

  execute(command: Command): CommandResult {
    switch (command.type) {
      case 'advanceDays':
        return this.advanceDays(command.days);
      case 'continue':
        return this.advanceDays(1);
    }
  }

  query<K extends QueryType>(type: K): QueryMap[K]['result'] {
    switch (type) {
      case 'summary':
        return this.summary() as QueryMap[K]['result'];
    }
    throw new Error(`unknown query ${String(type)}`);
  }

  private advanceDays(days: number): CommandResult {
    if (!Number.isInteger(days) || days < 1 || days > MAX_ADVANCE_DAYS) {
      return { ok: false, error: { code: 'invalidDays' } };
    }
    const events: DomainEvent[] = [];
    for (let i = 0; i < days; i++) {
      this.world.date = addDays(this.world.date, 1);
      this.world.career.daysPlayed += 1;
      events.push({ type: 'dayAdvanced', date: this.world.date });
      // Fases seguintes: processar jogos, mensagens e IA do dia, e parar aqui
      // quando surgir uma decisão obrigatória.
    }
    return { ok: true, events };
  }

  private summary(): ShellSummary {
    return {
      date: this.world.date,
      career: { startDate: this.world.startDate, daysPlayed: this.world.career.daysPlayed },
      club: null,
      nextCommitment: null,
      pending: {},
    };
  }
}
