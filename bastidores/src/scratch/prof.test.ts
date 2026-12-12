import { test } from 'vitest';
import { createWorld, Engine } from '../engine';
test('prof', () => {
  const w = createWorld({ seed: 's1', startYear: 2027, dataset: 'real', region: 'bra' });
  const e = new Engine(w) as unknown as Record<string, Record<string, unknown>>;
  (e as unknown as Engine).execute({ type: 'takeJob', clubId: 'flamengo' } as never);
  const times: Record<string, number> = {};
  const wrap = (objName: string, method: string) => {
    const obj = e[objName] as Record<string, (...a: unknown[]) => unknown>;
    if (!obj[method]) return; const orig = obj[method]!.bind(obj);
    obj[method] = (...a: unknown[]) => { const t = performance.now(); const r = orig(...a); times[`${objName}.${method}`] = (times[`${objName}.${method}`] ?? 0) + performance.now() - t; return r; };
  };
  for (const [o, ms] of [['market', ['onDay', 'afterMatch', 'window', 'wageBill', 'revalue']], ['people', ['onDay', 'onMarketEvents', 'effects', 'checkFired', 'coachForMatch']], ['finance', ['onDay', 'crowdFor', 'afterMatch', 'payWages', 'monthly', 'seasonEnd', 'retryOverdue', 'weeklyWages', 'recurringRevenue', 'expectedGate']], ['people', ['staffWageBill']]] as const)
    for (const m of ms) wrap(o, m);
  for (const m of ['aiWeek','aiOffers']) wrap('market', m);
  for (const m of ['processDay', 'playFixture', 'positionOf', 'form', 'drawCupRounds', 'reindex', 'leagueOf', 'standing']) {
    const orig = (e as unknown as Record<string, (...a: unknown[]) => unknown>)[m]!.bind(e);
    (e as unknown as Record<string, unknown>)[m] = (...a: unknown[]) => { const t = performance.now(); const r = orig(...a); times[m] = (times[m] ?? 0) + performance.now() - t; return r; };
  }
  const t = performance.now();
  (e as unknown as Engine).execute({ type: 'advanceDays', days: 90 } as never);
  console.log('total', Math.round(performance.now() - t));
  console.log(Object.entries(times).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${Math.round(v)}`).join('\n'));
}, 600000);
