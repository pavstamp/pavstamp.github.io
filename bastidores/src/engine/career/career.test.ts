import { describe, expect, it } from 'vitest';
import { addDays, gameDate } from '../core/gameDate';
import { cents } from '../core/money';
import { Engine, createWorld } from '../engine';
import type { CommandResult } from '../commands/types';
import { openSave } from '../save/migrations';
import { SAVE_FORMAT_ID } from '../save/saveFormat';
import type { WorldState } from '../state/world';
import { InvalidDirectorError } from '../world/create';
import {
  BACKGROUND_RULES,
  FREE_POINTS,
  canManage,
  directorWage,
  gainXp,
  interviewScore,
  presidentProfileOf,
  startingAttributes,
  xpToNext,
} from './director';
import { directorFromInput, type DirectorInput } from './init';

const INPUT: DirectorInput = { firstName: 'Ana', lastName: 'Souza', birthDate: '1985-04-10', nationality: 'BRA', background: 'analyst' };

function world(director?: DirectorInput, seed = 'carreira'): WorldState {
  return createWorld({ seed, startYear: 2027, ...(director ? { director } : {}) });
}

function ok(result: CommandResult): CommandResult & { ok: true } {
  if (!result.ok) throw new Error(`comando falhou: ${result.error.code}`);
  return result;
}

function code(result: CommandResult): string | null {
  return result.ok ? null : result.error.code;
}

/** Reabre o motor com o estado alterado. */
function edit(engine: Engine, fn: (w: WorldState) => void): Engine {
  const w = engine.snapshot();
  fn(w);
  return new Engine(w);
}

describe('criação do diretor (GDD 3.1)', () => {
  it('cada trajetória dá atributos, reputação e economias próprios', () => {
    expect(startingAttributes('exAgent')).toMatchObject({ negotiation: 15, network: 15 });
    expect(startingAttributes('executive')?.finance).toBe(15);
    expect(BACKGROUND_RULES.exPlayer.reputation).toBeGreaterThan(BACKGROUND_RULES.analyst.reputation);
    expect(BACKGROUND_RULES.analyst.attributes.talent).toBeGreaterThan(BACKGROUND_RULES.executive.attributes.talent);
  });

  it('pontos livres só para quem não tem experiência, com limite total e por atributo', () => {
    expect(startingAttributes('none', { negotiation: 7, talent: 7 })).toMatchObject({ negotiation: 15, talent: 15 });
    expect(startingAttributes('none', { negotiation: 8 })).toBeNull();
    expect(startingAttributes('none', { negotiation: 7, talent: 7, finance: 1 })).toBeNull();
    expect(FREE_POINTS).toBe(14);
    expect(startingAttributes('exPlayer', { negotiation: 1 })).toBeNull();
  });

  it('valida nome, nascimento, nacionalidade e idade', () => {
    const today = gameDate(2027, 1, 2);
    const nations = new Set(['BRA', 'ENG']);
    expect(directorFromInput(INPUT, today, nations)?.profile).toMatchObject({ firstName: 'Ana', background: 'analyst', reputation: 28, ignoreReputation: false });
    expect(directorFromInput({ ...INPUT, firstName: '  ' }, today, nations)).toBeNull();
    expect(directorFromInput({ ...INPUT, birthDate: '2010-01-01' }, today, nations)).toBeNull();
    expect(directorFromInput({ ...INPUT, birthDate: '1985-02-30' }, today, nations)).toBeNull();
    expect(directorFromInput({ ...INPUT, nationality: 'XYZ' }, today, nations)).toBeNull();
    expect(() => world({ ...INPUT, lastName: '' })).toThrow(InvalidDirectorError);
  });

  it('o mundo nasce com o diretor criado e vagas abertas', () => {
    const w = world({ ...INPUT, nickname: 'Aninha' });
    expect(w.career.profile).toMatchObject({ nickname: 'Aninha', reputation: 28 });
    expect(w.career.director.talent).toBe(16);
    expect(w.jobs.vacancies.length).toBeGreaterThan(0);
    expect(new Engine(w).query('summary').director).toMatchObject({ name: 'Aninha', firstJob: true });
  });
});

describe('reputação e emprego', () => {
  it('a reputação limita os clubes; a opção da carreira libera todos', () => {
    expect(canManage(28, 53, false)).toBe(true);
    expect(canManage(28, 54, false)).toBe(false);
    expect(canManage(28, 90, true)).toBe(true);
    const engine = new Engine(world(INPUT));
    const options = engine.query('clubOptions');
    expect(options.find((c) => c.id === 'ilha-bela')?.available).toBe(false);
    expect(options.find((c) => c.id === 'ferroviario')?.available).toBe(true);
    expect(code(engine.execute({ type: 'takeJob', clubId: 'ilha-bela' }))).toBe('reputationTooLow');
    ok(engine.execute({ type: 'takeJob', clubId: 'ferroviario' }));
    const p = engine.query('profile');
    expect(p.club?.id).toBe('ferroviario');
    expect(p.contract?.wageWeekly).toBe(directorWage(42));
    expect(p.history).toHaveLength(1);
  });

  it('salário do diretor cresce com a reputação do clube', () => {
    expect(directorWage(90)).toBeGreaterThan(directorWage(60));
    expect(directorWage(60)).toBeGreaterThan(directorWage(40));
    expect(directorWage(40) % 10_000).toBe(0);
  });

  it('entrevista: respostas que agradam ao perfil do presidente valem mais', () => {
    const base = { communication: 10, directorRep: 50, clubRep: 60, noise: 0 };
    const vain = interviewScore({ ...base, profile: 'vain', answers: ['titlesNow', 'needMoney', 'bringOwn'] });
    const austere = interviewScore({ ...base, profile: 'austere', answers: ['titlesNow', 'needMoney', 'bringOwn'] });
    expect(vain).toBeGreaterThan(austere + 20);
    expect(interviewScore({ ...base, communication: 18, profile: 'austere', answers: ['stability', 'withinMeans', 'keepCoach'] })).toBeGreaterThan(
      interviewScore({ ...base, communication: 4, profile: 'austere', answers: ['stability', 'withinMeans', 'keepCoach'] }),
    );
    expect(presidentProfileOf('s', 'x')).toBe(presidentProfileOf('s', 'x'));
  });

  it('candidatura: entrevista, resposta do clube, proposta e mudança de clube', () => {
    let engine = new Engine(world(INPUT));
    ok(engine.execute({ type: 'takeJob', clubId: 'ferroviario' }));
    const target = engine.snapshot().jobs.vacancies.find((v) => v.clubId !== 'ferroviario')!.clubId;
    engine = edit(engine, (w) => {
      w.career.profile.reputation = 70;
    });
    ok(engine.execute({ type: 'applyJob', clubId: target }));
    expect(code(engine.execute({ type: 'applyJob', clubId: target }))).toBe('alreadyApplied');
    const app = engine.query('jobs').applications[0]!;
    expect(app).toMatchObject({ status: 'interview', question: 'project', step: 0, steps: 3 });
    expect(code(engine.execute({ type: 'answerInterview', applicationId: app.id, answer: 'nonsense' }))).toBe('invalidOption');
    for (const q of ['titlesNow', 'withinMeans', 'evaluate']) ok(engine.execute({ type: 'answerInterview', applicationId: app.id, answer: q }));
    const waiting = engine.snapshot().jobs.applications[0]!;
    expect(waiting.status).toBe('waiting');
    // Nota alta garante a proposta; o prazo da resposta é de 3 a 7 dias.
    engine = edit(engine, (w) => {
      w.jobs.applications[0]!.fit = 95;
      w.career.relations.president = 80;
    });
    ok(engine.execute({ type: 'advanceTo', date: waiting.decideOn! }));
    const offer = engine.query('jobs').offers.find((o) => o.club.id === target && o.status === 'pending')!;
    expect(offer).toBeDefined();
    const r = ok(engine.execute({ type: 'respondJobOffer', offerId: offer.id, accept: true }));
    expect(r.events.some((e) => e.type === 'directorLeft' && e.reason === 'moved')).toBe(true);
    expect(r.events.some((e) => e.type === 'jobTaken' && e.clubId === target)).toBe(true);
    const w = engine.snapshot();
    expect(w.career.clubId).toBe(target);
    expect(w.career.profile.history.map((s) => s.reason)).toEqual(['moved', null]);
    expect(w.jobs.vacancies.some((v) => v.clubId === 'ferroviario')).toBe(true);
    expect(code(engine.execute({ type: 'applyJob', clubId: 'ferroviario' }))).toBe('recentlyLeft');
  });

  it('nota baixa: o clube recusa', () => {
    let engine = new Engine(world(INPUT));
    const target = engine.snapshot().jobs.vacancies[0]!.clubId;
    engine = edit(engine, (w) => {
      w.career.profile.ignoreReputation = true;
    });
    ok(engine.execute({ type: 'applyJob', clubId: target }));
    const id = engine.query('jobs').applications[0]!.id;
    for (const q of ['titlesNow', 'needMoney', 'bringOwn']) ok(engine.execute({ type: 'answerInterview', applicationId: id, answer: q }));
    engine = edit(engine, (w) => {
      w.jobs.applications[0]!.fit = 10;
    });
    ok(engine.execute({ type: 'advanceDays', days: 8 }));
    expect(engine.snapshot().jobs.applications[0]!.status).toBe('rejected');
    expect(engine.snapshot().people.messages.some((m) => m.key === 'jobRejected')).toBe(true);
  });

  it('pedir demissão: fica sem clube, a vaga abre e a reputação cai um pouco', () => {
    const engine = new Engine(world(INPUT));
    ok(engine.execute({ type: 'takeJob', clubId: 'aguas-claras' }));
    const before = engine.query('profile').reputation;
    const r = ok(engine.execute({ type: 'resign' }));
    expect(r.events.some((e) => e.type === 'directorLeft' && e.reason === 'resigned')).toBe(true);
    const w = engine.snapshot();
    expect(w.career.clubId).toBeNull();
    expect(w.career.profile.reputation).toBe(before - 1);
    expect(w.jobs.vacancies.some((v) => v.clubId === 'aguas-claras')).toBe(true);
    expect(code(engine.execute({ type: 'resign' }))).toBe('noCareer');
    expect(code(engine.execute({ type: 'takeJob', clubId: 'estrela' }))).toBe('applyInstead');
  });

  it('sem clube, convites chegam com o tempo', () => {
    let engine = new Engine(world(undefined, 'convites'));
    engine = edit(engine, (w) => {
      w.career.profile.reputation = 70;
      w.career.profile.history.push({ clubId: 'estrela', from: w.date, to: w.date, reason: 'resigned', seasons: [], honours: [] });
      w.jobs.vacancies.push({ clubId: 'planalto', openedOn: w.date, closesOn: addDays(w.date, 300) });
    });
    ok(engine.execute({ type: 'advanceTo', date: gameDate(2027, 8, 2) }));
    expect(engine.snapshot().jobs.offers.some((o) => o.approach)).toBe(true);
  });
});

describe('contrato, salário e cursos', () => {
  it('salário entra nas economias toda segunda', () => {
    const engine = new Engine(world(INPUT));
    ok(engine.execute({ type: 'takeJob', clubId: 'ferroviario' }));
    const before = engine.query('profile').savings;
    ok(engine.execute({ type: 'advanceDays', days: 14 }));
    expect(engine.query('profile').savings).toBe(before + 2 * directorWage(42));
  });

  it('presidente satisfeito renova; insatisfeito deixa o contrato acabar', () => {
    const base = new Engine(world(INPUT));
    ok(base.execute({ type: 'takeJob', clubId: 'ferroviario' }));
    const happy = edit(base, (w) => {
      w.career.profile.contract!.endDate = addDays(w.date, 100);
      w.career.relations.president = 70;
    });
    ok(happy.execute({ type: 'advanceDays', days: 1 }));
    expect(happy.snapshot().career.profile.contract!.endDate).toBeGreaterThan(addDays(happy.date, 600));
    expect(happy.snapshot().people.messages.some((m) => m.key === 'directorRenewed')).toBe(true);

    const unhappy = edit(base, (w) => {
      w.career.profile.contract!.endDate = addDays(w.date, 5);
      w.career.relations.president = 30;
    });
    ok(unhappy.execute({ type: 'advanceDays', days: 1 }));
    expect(unhappy.snapshot().people.messages.some((m) => m.key === 'directorNotRenewed')).toBe(true);
    ok(unhappy.execute({ type: 'advanceDays', days: 6 }));
    const w = unhappy.snapshot();
    expect(w.career.clubId).toBeNull();
    expect(w.career.profile.history.at(-1)?.reason).toBe('contractEnded');
  });

  it('curso: pago do bolso, um por vez, atributo sobe ao terminar', () => {
    const engine = new Engine(world(INPUT));
    const before = engine.query('profile');
    expect(code(engine.execute({ type: 'startCourse', courseId: 'network' }))).toBe('reputationTooLow');
    ok(engine.execute({ type: 'startCourse', courseId: 'media' }));
    expect(code(engine.execute({ type: 'startCourse', courseId: 'scouting' }))).toBe('courseActive');
    expect(engine.query('profile').savings).toBe(before.savings - cents(900_000));
    ok(engine.execute({ type: 'advanceDays', days: 31 }));
    const after = engine.snapshot();
    expect(after.career.director.communication).toBe(BACKGROUND_RULES.analyst.attributes.communication + 2);
    expect(after.career.profile.coursesDone).toEqual(['media']);
    expect(code(engine.execute({ type: 'startCourse', courseId: 'media' }))).toBe('courseDone');
  });

  it('experiência: atributos altos sobem mais devagar e param em 20', () => {
    expect(xpToNext(15)).toBeGreaterThan(xpToNext(8));
    expect(gainXp(10, 0, 16)).toEqual({ value: 11, xp: 0, gained: 1 });
    expect(gainXp(19, 0, 100)).toMatchObject({ value: 20, gained: 1 });
  });
});

describe('save v8', () => {
  it('save v7 ganha perfil sem limite de reputação, currículo e vagas', () => {
    const engine = new Engine(world());
    ok(engine.execute({ type: 'takeJob', clubId: 'ilha-bela' }));
    const v7 = engine.snapshot() as unknown as Record<string, unknown> & { career: Record<string, unknown> };
    delete v7.career['profile'];
    delete v7['jobs'];
    delete v7['history'];
    const r = openSave({ format: SAVE_FORMAT_ID, formatVersion: 7, world: v7 });
    if (!r.ok) throw new Error(r.error);
    expect(r.envelope.formatVersion).toBe(8);
    const w = r.envelope.world;
    expect(w.career.profile).toMatchObject({ ignoreReputation: true, reputation: 50 });
    expect(w.career.profile.history).toHaveLength(1);
    expect(w.career.profile.contract).not.toBeNull();
    expect(w.history.seasons).toEqual([]);
    expect(new Engine(w).query('jobs').vacancies.length).toBeGreaterThan(0);
  });
});
