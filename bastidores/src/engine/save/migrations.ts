import { addDays, type GameDate } from '../core/gameDate';
import { toYmd } from '../core/gameDate';
import { Engine, createWorld } from '../engine';
import { migrateSave, type MigrateResult, type Migration } from './saveFormat';
import { initMarket } from '../world/marketInit';
import type { WorldState } from '../state/world';

/**
 * v1 → v2 (Fase 1): o mundo v1 tinha só data e carreira. Como tudo é
 * determinístico, recriamos o mundo da mesma semente e avançamos até a data
 * do save, mantendo os dias jogados.
 */
export const migrateV1toV2: Migration = (raw) => {
  const v1 = raw as { seed: string; date: GameDate; startDate: GameDate; career: { clubId: string | null; daysPlayed: number } };
  const world = createWorld({ seed: v1.seed, startYear: toYmd(v1.startDate).year });
  const engine = new Engine(world);
  let remaining = v1.date - world.date;
  while (remaining > 0) {
    const step = Math.min(remaining, 366);
    engine.execute({ type: 'advanceTo', date: addDays(engine.date, step) });
    remaining -= step;
  }
  const out = engine.snapshot();
  out.career.daysPlayed = v1.career.daysPlayed;
  return out;
};

/**
 * v2 → v3 (Fase 2): entra o mercado. Jogadores ganham empréstimo e revenda
 * vazios, chegam os livres (gerados da semente) e o teto salarial ganha
 * folga sobre a folha. Mundos que já vêm com mercado passam direto.
 */
export const migrateV2toV3: Migration = (raw) => {
  const world = raw as WorldState & { market?: unknown };
  if (world.market) return world;
  initMarket(world as WorldState);
  return world;
};

/** Registro de migrações: a chave N transforma um mundo da versão N na N+1. */
export const MIGRATIONS: Readonly<Record<number, Migration>> = {
  1: migrateV1toV2,
  2: migrateV2toV3,
};

/** Abre um save cru: valida, aplica as migrações e devolve o envelope atual. */
export function openSave(raw: unknown): MigrateResult {
  return migrateSave(raw, MIGRATIONS);
}
