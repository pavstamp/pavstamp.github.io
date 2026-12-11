import type { GameDate } from '../core/gameDate';
import type { RngState } from '../core/rng';

/**
 * Estado completo do mundo. É o que vai para o save, junto com a versão do
 * formato. Na Fase 0 o mundo ainda está vazio: só data, semente e carreira.
 */
export interface WorldState {
  /** Semente original da carreira (só informativa; o estado vivo é `rng`). */
  readonly seed: string;
  rng: RngState;
  date: GameDate;
  readonly startDate: GameDate;
  career: CareerState;
}

export interface CareerState {
  /** Clube atual do diretor; null = desempregado. */
  clubId: string | null;
  /** Dias de jogo já vividos nesta carreira. */
  daysPlayed: number;
}
