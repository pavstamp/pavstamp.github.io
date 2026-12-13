import { addDays, type GameDate } from '../core/gameDate';
import { toYmd } from '../core/gameDate';
import { Engine, createWorld } from '../engine';
import { migrateSave, type MigrateResult, type Migration } from './saveFormat';
import { initMarket } from '../world/marketInit';
import { initPeople } from '../world/peopleInit';
import { initFinance } from '../world/financeInit';
import { initLife } from '../world/lifeInit';
import { initCareer } from '../career/init';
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

/**
 * v3 → v4 (Fase 3): entram técnicos livres, funcionários, agentes,
 * atributos do diretor e o estado das pessoas (mensagens, pedidos,
 * reuniões). A meta da temporada é calculada pelo motor ao abrir.
 */
export const migrateV3toV4: Migration = (raw) => {
  const world = raw as WorldState;
  initPeople(world);
  return world;
};

/**
 * v4 → v5 (Fase 4): entram as finanças — livro-caixa, preços, sócios,
 * patrocínios, dívida histórica e regras de fair play — geradas da semente.
 */
export const migrateV4toV5: Migration = (raw) => {
  const world = raw as WorldState;
  initFinance(world);
  return world;
};

/**
 * v5 → v6 (Fase 5): o mundo passa a dizer de qual banco de dados veio. Saves
 * antigos são do mundo fictício, com carreira no Brasil.
 */
export const migrateV5toV6: Migration = (raw) => {
  const world = raw as WorldState & { dataset?: string; region?: string };
  world.dataset ??= 'fictional';
  world.region ??= 'bra';
  return world;
};

/**
 * v6 → v7 (Fase 6): entra o clube vivo — estrutura de todos os clubes,
 * imprensa e base. Política, torcida e jornalistas da carreira em andamento
 * nascem quando o motor abre o save.
 */
export const migrateV6toV7: Migration = (raw) => {
  const world = raw as WorldState;
  initLife(world);
  return world;
};

/**
 * v7 → v8 (Fase 7): perfil do diretor (sorteado, sem limite de reputação,
 * já que o clube foi escolhido antes), vagas abertas e histórico vazio.
 */
export const migrateV7toV8: Migration = (raw) => {
  const world = raw as WorldState;
  initCareer(world);
  return world;
};

/** Registro de migrações: a chave N transforma um mundo da versão N na N+1. */
export const MIGRATIONS: Readonly<Record<number, Migration>> = {
  1: migrateV1toV2,
  2: migrateV2toV3,
  3: migrateV3toV4,
  4: migrateV4toV5,
  5: migrateV5toV6,
  6: migrateV6toV7,
  7: migrateV7toV8,
};

/** Abre um save cru: valida, aplica as migrações e devolve o envelope atual. */
export function openSave(raw: unknown): MigrateResult {
  return migrateSave(raw, MIGRATIONS);
}
