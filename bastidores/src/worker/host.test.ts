import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { openDb, type BastidoresDb } from '../persistence/db';
import { SaveRepository } from '../persistence/saveRepository';
import { createEngineHost } from './host';
import { gameDate } from '../engine';

let dbs: BastidoresDb[] = [];
afterEach(async () => {
  for (const db of dbs) {
    db.close();
    await db.delete();
  }
  dbs = [];
});

function setup() {
  const db = openDb(`test-${Math.random()}`);
  dbs.push(db);
  let t = 1_000;
  let id = 0;
  const host = createEngineHost({
    repo: new SaveRepository(db, () => t),
    clock: () => t,
    newId: () => `save-${++id}`,
    newSeed: () => 'seed',
  });
  return { host, tick: (ms: number) => (t += ms) };
}

describe('host do motor (worker) com saves no IndexedDB', () => {
  it('sem carreira, comandos devolvem noCareer', async () => {
    const { host } = setup();
    expect(await host.command({ type: 'continue' })).toEqual({ ok: false, error: 'noCareer' });
    expect(await host.saveCareer()).toEqual({ ok: false, error: 'noCareer' });
    expect(await host.listSaves()).toEqual([]);
  });

  it('nova carreira cria um save vazio na lista', async () => {
    const { host } = setup();
    const created = await host.newCareer({ saveName: 'Minha carreira', startYear: 2027, dataset: 'fictional' });
    expect(created).toMatchObject({ ok: true, value: { date: gameDate(2027, 1, 2), club: null } });
    const list = await host.listSaves();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ id: 'save-1', name: 'Minha carreira', gameDate: gameDate(2027, 1, 2), formatVersion: 8 });
  });

  it('salvar e recarregar mantém data e tempo jogado', async () => {
    const { host, tick } = setup();
    await host.newCareer({ saveName: 'A', startYear: 2027, dataset: 'fictional' });
    await host.command({ type: 'advanceDays', days: 10 });
    tick(60_000);
    const saved = await host.saveCareer();
    expect(saved).toMatchObject({ ok: true, value: { gameDate: gameDate(2027, 1, 12), playTimeMs: 60_000 } });

    await host.command({ type: 'advanceDays', days: 5 }); // não salvo
    await host.closeCareer();
    const loaded = await host.loadSave('save-1');
    expect(loaded).toMatchObject({ ok: true, value: { date: gameDate(2027, 1, 12) } });
  });

  it('o mesmo save recarregado produz o mesmo futuro (semente no save)', async () => {
    const { host } = setup();
    await host.newCareer({ saveName: 'A', startYear: 2027, dataset: 'fictional' });
    await host.saveCareer();
    const a = await host.command({ type: 'advanceDays', days: 3 });
    await host.loadSave('save-1');
    const b = await host.command({ type: 'advanceDays', days: 3 });
    expect(a).toEqual(b);
  });

  it('excluir remove o save e encerra a sessão se for o atual', async () => {
    const { host } = setup();
    await host.newCareer({ saveName: 'A', startYear: 2027, dataset: 'fictional' });
    await host.deleteSave('save-1');
    expect(await host.listSaves()).toEqual([]);
    expect(await host.currentSaveId()).toBeNull();
    expect(await host.loadSave('save-1')).toEqual({ ok: false, error: 'saveNotFound' });
  });

  it('lista os saves do mais recente para o mais antigo', async () => {
    const { host, tick } = setup();
    await host.newCareer({ saveName: 'Antigo', startYear: 2027, dataset: 'fictional' });
    tick(1_000);
    await host.newCareer({ saveName: 'Novo', startYear: 2027, dataset: 'fictional' });
    expect((await host.listSaves()).map((s) => s.name)).toEqual(['Novo', 'Antigo']);
  });
});
