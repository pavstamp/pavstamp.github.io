// Fachada pública do motor. Interface e worker importam só daqui.
export * from './core/gameDate';
export * as money from './core/money';
export type { Cents } from './core/money';
export { Rng, type RngState } from './core/rng';
export * from './commands/types';
export * from './state/world';
export type { Position, Formation, Attributes, AttributeKey, Personality } from './data/schemas';
export { POSITIONS, ATTRIBUTE_KEYS, FORMATIONS } from './data/schemas';
export { sectorOf } from './people/ability';
export { Engine, createWorld, MAX_ADVANCE_DAYS, starsFor, type NewWorldOptions } from './engine';
export * from './save/saveFormat';
export { MIGRATIONS, openSave } from './save/migrations';
export { DATASETS, REGIONS, type Dataset, type Region } from './state/world';
export { InvalidDirectorError } from './world/create';
export type { DirectorInput } from './career/init';
export { MIN_DIRECTOR_AGE, MAX_DIRECTOR_AGE, NAME_MAX } from './career/init';
export { BACKGROUND_RULES, FREE_POINTS, FREE_BASE, FREE_CAP, INTERVIEW_QUESTIONS, REPUTATION_MARGIN, COURSES } from './career/director';
