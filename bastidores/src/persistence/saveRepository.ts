import type { BastidoresDb, SaveMeta } from './db';

export type NewSaveMeta = Omit<SaveMeta, 'createdAt' | 'updatedAt'>;

/** Leitura e escrita de saves. Cada gravação é atômica (meta + blob juntos). */
export class SaveRepository {
  constructor(
    private readonly db: BastidoresDb,
    private readonly now: () => number = () => Date.now(),
  ) {}

  async list(): Promise<SaveMeta[]> {
    return this.db.saves.orderBy('updatedAt').reverse().toArray();
  }

  async get(id: string): Promise<{ meta: SaveMeta; envelope: unknown } | null> {
    return this.db.transaction('r', this.db.saves, this.db.saveBlobs, async () => {
      const meta = await this.db.saves.get(id);
      const blob = await this.db.saveBlobs.get(id);
      if (!meta || !blob) return null;
      return { meta, envelope: blob.envelope };
    });
  }

  async put(meta: NewSaveMeta, envelope: unknown): Promise<SaveMeta> {
    return this.db.transaction('rw', this.db.saves, this.db.saveBlobs, async () => {
      const existing = await this.db.saves.get(meta.id);
      const time = this.now();
      const full: SaveMeta = { ...meta, createdAt: existing?.createdAt ?? time, updatedAt: time };
      await this.db.saves.put(full);
      await this.db.saveBlobs.put({ id: meta.id, envelope });
      return full;
    });
  }

  async delete(id: string): Promise<void> {
    await this.db.transaction('rw', this.db.saves, this.db.saveBlobs, async () => {
      await this.db.saves.delete(id);
      await this.db.saveBlobs.delete(id);
    });
  }
}
