// Fachada pública do motor. Interface e worker importam só daqui.
export * from './core/gameDate';
export * as money from './core/money';
export type { Cents } from './core/money';
export { Rng, type RngState } from './core/rng';
export * from './commands/types';
export * from './state/world';
export { Engine, createWorld, MAX_ADVANCE_DAYS, type NewWorldOptions } from './engine';
export * from './save/saveFormat';
