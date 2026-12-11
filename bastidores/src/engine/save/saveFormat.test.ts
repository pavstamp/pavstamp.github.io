import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createWorld } from '../engine';
import { CURRENT_SAVE_VERSION, SAVE_FORMAT_ID, createEnvelope, migrateSave as rawMigrate, type Migration } from './saveFormat';
import { MIGRATIONS } from './migrations';

const migrateSave = (raw: unknown, m: Readonly<Record<number, Migration>> = MIGRATIONS, v?: number, s?: never) => rawMigrate(raw, m, v, s);

describe('formato do save', () => {
  const world = createWorld({ seed: 's', startYear: 2027 });

  it('envelope atual passa direto, sem migração', () => {
    const raw = JSON.parse(JSON.stringify(createEnvelope(world)));
    const result = migrateSave(raw);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.migratedFrom).toBeNull();
      expect(result.envelope.world).toEqual(world);
      expect(result.envelope.formatVersion).toBe(CURRENT_SAVE_VERSION);
    }
  });

  it('recusa arquivo que não é save', () => {
    expect(migrateSave({ hello: 'world' })).toMatchObject({ ok: false, error: 'saveCorrupted' });
    expect(migrateSave(null)).toMatchObject({ ok: false, error: 'saveCorrupted' });
  });

  it('recusa save de versão mais nova que o jogo', () => {
    expect(migrateSave({ format: SAVE_FORMAT_ID, formatVersion: CURRENT_SAVE_VERSION + 1, world })).toEqual({
      ok: false,
      error: 'saveTooNew',
    });
  });

  it('recusa mundo que não passa no esquema', () => {
    const broken = { ...createEnvelope(world), world: { ...world, date: 'ontem' } };
    expect(migrateSave(broken)).toMatchObject({ ok: false, error: 'saveCorrupted' });
  });

  it('aplica migrações em ordem até a versão atual', () => {
    const schema = z.object({ a: z.number(), b: z.number(), c: z.number() });
    const migrations = {
      1: (w: unknown) => ({ ...(w as object), b: 2 }),
      2: (w: unknown) => ({ ...(w as object), c: 3 }),
    };
    const result = migrateSave(
      { format: SAVE_FORMAT_ID, formatVersion: 1, world: { a: 1 } },
      migrations,
      3,
      schema as never,
    );
    expect(result).toMatchObject({ ok: true, migratedFrom: 1, envelope: { formatVersion: 3, world: { a: 1, b: 2, c: 3 } } });
  });

  it('falha de forma clara quando falta uma migração', () => {
    const result = migrateSave({ format: SAVE_FORMAT_ID, formatVersion: 1, world: {} }, {}, 2);
    expect(result).toMatchObject({ ok: false, error: 'saveCorrupted' });
  });
});
