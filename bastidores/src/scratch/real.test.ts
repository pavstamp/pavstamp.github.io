import { test } from 'vitest';
import { createWorld, Engine } from '../engine';
import { toYmd } from '../engine/core/gameDate';
const d = (n: number) => { const y = toYmd(n as never); return `${y.year}-${y.month}-${y.day}`; };
test('real world perf', () => {
  let t = performance.now();
  const w = createWorld({ seed: 's1', startYear: 2027, dataset: 'real', region: 'bra' });
  console.log('create', Math.round(performance.now() - t), 'players', Object.keys(w.players).length, 'size', JSON.stringify(w).length);
  for (const c of Object.values(w.competitions)) {
    const fx = w.fixtures.filter((f) => f.competitionId === c.id);
    console.log(c.id, c.season, c.rounds, d(fx[0]!.date), d(fx.at(-1)!.date), c.roundDates?.map(d).join(',') ?? '');
  }
  const e = new Engine(w);
  e.execute({ type: 'takeJob', clubId: 'flamengo' } as never);
  t = performance.now();
  for (let i = 0; i < 12; i++) {
    const t0 = performance.now();
    const r = e.execute({ type: 'advanceDays', days: 30 } as never);
    if (!r.ok) console.log('fail', r);
    console.log('month', i, Math.round(performance.now() - t0));
  }
  console.log('advance 360d', Math.round(performance.now() - t));
  const s = e.snapshot();
  console.log('size', JSON.stringify(s).length, 'reports', Object.keys(s.reports).length);
  for (const c of Object.values(s.competitions).filter((c) => c.type === 'cup')) {
    const fx = s.fixtures.filter((f) => f.competitionId === c.id);
    console.log(c.id, 'fixtures', fx.length, 'played', fx.filter((f) => f.score).length, 'pens', fx.filter((f) => f.penalties).length);
  }
  const ov = e.query('financeOverview' as never) as { wageRatio?: number };
  console.log(JSON.stringify(ov).slice(0, 400));
}, 600000);
