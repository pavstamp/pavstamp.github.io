import {
  Engine,
  createEnvelope,
  createWorld,
  openSave,
  type Command,
  type CommandResult,
  type EngineErrorCode,
  type QueryParams,
  type QueryResult,
  type QueryType,
  type ShellSummary,
  type Dataset,
  type Region,
  type DirectorInput,
  InvalidDirectorError,
} from '../engine';
import type { SaveMeta } from '../persistence/db';
import type { SaveRepository } from '../persistence/saveRepository';

/**
 * Lado do worker: guarda o motor vivo e os saves. A interface só recebe
 * resumos e resultados, nunca o estado inteiro do mundo.
 */
export interface NewCareerInput {
  readonly saveName: string;
  readonly startYear: number;
  /** Opcional: semente fixa (testes e depuração). */
  readonly seed?: string;
  /** Onde a carreira começa (padrão: Brasil). */
  readonly region?: Region;
  /** Banco de dados (padrão: o mundo real; os testes usam o fictício). */
  readonly dataset?: Dataset;
  /** Criação do diretor (Fase 7). */
  readonly director?: DirectorInput;
}

export type HostResult<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: EngineErrorCode };

export interface CommandResponse {
  readonly result: CommandResult;
  readonly summary: ShellSummary;
}

export interface EngineHostApi {
  listSaves(): Promise<SaveMeta[]>;
  newCareer(input: NewCareerInput): Promise<HostResult<ShellSummary>>;
  loadSave(id: string): Promise<HostResult<ShellSummary>>;
  saveCareer(): Promise<HostResult<SaveMeta>>;
  deleteSave(id: string): Promise<void>;
  closeCareer(): Promise<void>;
  currentSaveId(): Promise<string | null>;
  command(command: Command): Promise<HostResult<CommandResponse>>;
  summary(): Promise<HostResult<ShellSummary>>;
  /** Consultas de leitura para as telas (elenco, tabela, súmula…). */
  query<K extends QueryType>(type: K, params: QueryParams<K>): Promise<HostResult<QueryResult<K>>>;
}

interface Session {
  engine: Engine;
  saveId: string;
  saveName: string;
  playTimeBaseMs: number;
  sessionStartedAt: number;
}

export interface HostDeps {
  readonly repo: SaveRepository;
  readonly clock?: () => number;
  readonly newId?: () => string;
  readonly newSeed?: () => string;
}

export function createEngineHost({ repo, clock = () => Date.now(), newId, newSeed }: HostDeps): EngineHostApi {
  let session: Session | null = null;
  const makeId = newId ?? (() => crypto.randomUUID());
  // A semente inicial de uma carreira nova vem de fora do motor; depois disso
  // tudo é determinístico e a semente viaja no save.
  const makeSeed = newSeed ?? (() => crypto.randomUUID());

  const noCareer = { ok: false, error: 'noCareer' } as const;

  return {
    listSaves: () => repo.list(),

    async newCareer(input) {
      let world;
      try {
        world = createWorld({ seed: input.seed ?? makeSeed(), startYear: input.startYear, dataset: input.dataset ?? 'real', region: input.region ?? 'bra', ...(input.director ? { director: input.director } : {}) });
      } catch (e) {
        if (e instanceof InvalidDirectorError) return { ok: false, error: 'invalidDirector' };
        throw e;
      }
      session = {
        engine: new Engine(world),
        saveId: makeId(),
        saveName: input.saveName,
        playTimeBaseMs: 0,
        sessionStartedAt: clock(),
      };
      await persist(session);
      return { ok: true, value: session.engine.query('summary') };
    },

    async loadSave(id) {
      const stored = await repo.get(id);
      if (!stored) return { ok: false, error: 'saveNotFound' };
      const migrated = openSave(stored.envelope);
      if (!migrated.ok) return { ok: false, error: migrated.error };
      session = {
        engine: new Engine(migrated.envelope.world),
        saveId: stored.meta.id,
        saveName: stored.meta.name,
        playTimeBaseMs: stored.meta.playTimeMs,
        sessionStartedAt: clock(),
      };
      return { ok: true, value: session.engine.query('summary') };
    },

    async saveCareer() {
      if (!session) return noCareer;
      return { ok: true, value: await persist(session) };
    },

    async deleteSave(id) {
      if (session?.saveId === id) session = null;
      await repo.delete(id);
    },

    async closeCareer() {
      session = null;
    },

    async currentSaveId() {
      return session?.saveId ?? null;
    },

    async command(command) {
      if (!session) return noCareer;
      const result = session.engine.execute(command);
      return { ok: true, value: { result, summary: session.engine.query('summary') } };
    },

    async summary() {
      if (!session) return noCareer;
      return { ok: true, value: session.engine.query('summary') };
    },

    async query(type, params) {
      if (!session) return noCareer;
      return { ok: true, value: session.engine.query(type, params) };
    },
  };

  async function persist(s: Session): Promise<SaveMeta> {
    const world = s.engine.snapshot();
    const envelope = createEnvelope(world);
    const summary = s.engine.query('summary');
    const now = clock();
    const playTimeMs = s.playTimeBaseMs + (now - s.sessionStartedAt);
    s.playTimeBaseMs = playTimeMs;
    s.sessionStartedAt = now;
    return repo.put(
      {
        id: s.saveId,
        name: s.saveName,
        kind: 'manual',
        clubId: summary.club?.id ?? null,
        clubName: summary.club?.name ?? null,
        clubColor: summary.club?.primaryColor ?? null,
        gameDate: world.date,
        playTimeMs,
        formatVersion: envelope.formatVersion,
      },
      envelope,
    );
  }
}
