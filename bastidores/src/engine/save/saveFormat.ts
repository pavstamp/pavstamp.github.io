import { z } from 'zod';
import type { WorldState } from '../state/world';
import type { GameDate } from '../core/gameDate';

/**
 * Formato do save: estado do mundo + semente do aleatório + versão do formato.
 * Ao abrir um save antigo, `migrateSave` aplica as migrações em ordem.
 */
export const SAVE_FORMAT_ID = 'bastidores-save';
export const CURRENT_SAVE_VERSION = 1;

const gameDateSchema = z.number().int().transform((n) => n as GameDate);
const rngStateSchema = z.tuple([z.number().int(), z.number().int(), z.number().int(), z.number().int()]);

export const worldStateSchemaV1 = z.object({
  seed: z.string().min(1),
  rng: rngStateSchema,
  date: gameDateSchema,
  startDate: gameDateSchema,
  career: z.object({
    clubId: z.string().nullable(),
    daysPlayed: z.number().int().nonnegative(),
  }),
});

export const saveEnvelopeSchema = z.object({
  format: z.literal(SAVE_FORMAT_ID),
  formatVersion: z.number().int().positive(),
  world: z.unknown(),
});

export interface SaveEnvelope {
  readonly format: typeof SAVE_FORMAT_ID;
  readonly formatVersion: number;
  readonly world: WorldState;
}

/** Migração de uma versão para a seguinte: recebe o mundo cru da versão N. */
export type Migration = (world: unknown) => unknown;

/**
 * Registro de migrações: a chave N transforma um mundo da versão N na N+1.
 * Vazio enquanto existir só a versão 1.
 */
export const MIGRATIONS: Readonly<Record<number, Migration>> = {};

export type SaveLoadError = 'saveCorrupted' | 'saveTooNew';

export type MigrateResult =
  | { readonly ok: true; readonly envelope: SaveEnvelope; readonly migratedFrom: number | null }
  | { readonly ok: false; readonly error: SaveLoadError; readonly detail?: string };

export function createEnvelope(world: WorldState): SaveEnvelope {
  return { format: SAVE_FORMAT_ID, formatVersion: CURRENT_SAVE_VERSION, world };
}

export function migrateSave(
  raw: unknown,
  migrations: Readonly<Record<number, Migration>> = MIGRATIONS,
  currentVersion: number = CURRENT_SAVE_VERSION,
  schema: z.ZodType<WorldState, unknown> = worldStateSchemaV1 as unknown as z.ZodType<WorldState, unknown>,
): MigrateResult {
  const envelope = saveEnvelopeSchema.safeParse(raw);
  if (!envelope.success) return { ok: false, error: 'saveCorrupted', detail: envelope.error.message };
  let { formatVersion: version, world } = envelope.data;
  if (version > currentVersion) return { ok: false, error: 'saveTooNew' };
  const from = version;
  while (version < currentVersion) {
    const step = migrations[version];
    if (!step) return { ok: false, error: 'saveCorrupted', detail: `missing migration ${version}` };
    world = step(world);
    version++;
  }
  const parsed = schema.safeParse(world);
  if (!parsed.success) return { ok: false, error: 'saveCorrupted', detail: parsed.error.message };
  return {
    ok: true,
    envelope: { format: SAVE_FORMAT_ID, formatVersion: currentVersion, world: parsed.data },
    migratedFrom: from === currentVersion ? null : from,
  };
}
