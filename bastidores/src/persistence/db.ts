import Dexie, { type EntityTable } from 'dexie';

/** Metadados de um save, listados sem carregar o mundo inteiro. */
export interface SaveMeta {
  id: string;
  name: string;
  kind: 'manual' | 'auto';
  clubId: string | null;
  clubName: string | null;
  clubColor: string | null;
  /** GameDate (dias desde 1900-01-01). */
  gameDate: number;
  /** Tempo real jogado, em milissegundos. */
  playTimeMs: number;
  /** Carimbos de tempo reais (Date.now) só para ordenar a lista de saves. */
  createdAt: number;
  updatedAt: number;
  formatVersion: number;
}

/** Conteúdo do save, guardado separado para a lista abrir rápido. */
export interface SaveBlob {
  id: string;
  envelope: unknown;
}

export type BastidoresDb = Dexie & {
  saves: EntityTable<SaveMeta, 'id'>;
  saveBlobs: EntityTable<SaveBlob, 'id'>;
};

export const DB_NAME = 'bastidores';

export function openDb(name: string = DB_NAME): BastidoresDb {
  const db = new Dexie(name) as BastidoresDb;
  db.version(1).stores({
    saves: 'id, updatedAt, name',
    saveBlobs: 'id',
  });
  return db;
}
