import { describe, expect, it } from 'vitest';
import { addDays, gameDate } from '../core/gameDate';
import { cents } from '../core/money';
import { Engine, createWorld } from '../engine';
import { openSave } from '../save/migrations';
import { SAVE_FORMAT_ID } from '../save/saveFormat';
import type { CommandResult } from '../commands/types';
import { STAFF_ROLES, type WorldState } from '../state/world';
import { AGENT_COUNT } from './agents';
import { FREE_COACH_COUNT, INTERVIEW_STEPS, interviewFit } from './coaches';
import { FREE_STAFF_PER_ROLE } from './staff';
import { TRUST } from './requests';

const CAREER = 'riacho-grande';

function world(seed = 'pessoas'): WorldState {
  return createWorld({ seed, startYear: 2027 });
}

function hired(w: WorldState = world()): Engine {
  const engine = new Engine(w);
  ok(engine.execute({ type: 'takeJob', clubId: CAREER }));
  return engine;
}

function ok(result: CommandResult): CommandResult & { ok: true } {
  if (!result.ok) throw new Error(`comando falhou: ${result.error.code}`);
  return result;
}

function code(result: CommandResult): string | null {
  return result.ok ? null : result.error.code;
}

describe('mundo das pessoas', () => {
  it('cada clube tem auxiliar e quadro de funcionários; há livres em todos os cargos', () => {
    const w = world();
    for (const club of Object.keys(w.clubs)) {
      const staff = Object.values(w.staff).filter((s) => s.clubId === club);
      expect(staff.some((s) => s.role === 'assistant')).toBe(true);
      for (const s of staff) expect(s.contract?.wageWeekly).toBeGreaterThan(0);
    }
    for (const role of STAFF_ROLES) {
      expect(Object.values(w.staff).filter((s) => !s.clubId && s.role === role)).toHaveLength(FREE_STAFF_PER_ROLE);
    }
  });

  it('agentes, técnicos livres e perfil completo dos técnicos', () => {
    const w = world();
    expect(Object.keys(w.agents)).toHaveLength(AGENT_COUNT);
    const players = Object.values(w.players);
    const withAgent = players.filter((p) => p.agentId && w.agents[p.agentId]).length;
    expect(withAgent / players.length).toBeGreaterThan(0.8);
    expect(Object.values(w.coaches).filter((c) => !c.clubId)).toHaveLength(FREE_COACH_COUNT);
    for (const c of Object.values(w.coaches)) {
      expect(c.style).toBeTruthy();
      expect(c.rigidity).toBeGreaterThanOrEqual(1);
      expect(c.interim).toBe(false);
    }
  });

  it('a mesma semente gera as mesmas pessoas', () => {
    const a = world('igual');
    const b = world('igual');
    expect(a.staff).toEqual(b.staff);
    expect(a.agents).toEqual(b.agents);
    expect(Object.values(a.players).map((p) => p.agentId)).toEqual(Object.values(b.players).map((p) => p.agentId));
  });
});

describe('assumir o clube', () => {
  it('relações neutras, meta da diretoria e mensagem de boas-vindas importante', () => {
    const engine = hired();
    const w = engine.snapshot();
    expect(w.career.goal).not.toBeNull();
    expect(w.career.relations).toEqual({ president: 50, coach: 50, dressingRoom: 50, fans: 50, board: 50 });
    const inbox = engine.query('inbox');
    expect(inbox[0]).toMatchObject({ key: 'welcome', from: 'president', important: true, read: false });
    expect(engine.query('summary').pending['inbox']).toBe(1);
    ok(engine.execute({ type: 'markRead' }));
    expect(engine.query('summary').pending['inbox']).toBeUndefined();
  });

  it('a Mesa mostra as cinco relações com o que cada um quer', () => {
    const engine = hired();
    const rel = engine.query('relations');
    expect(rel.map((r) => r.key)).toEqual(['president', 'coach', 'dressingRoom', 'fans', 'board']);
    expect(rel.find((r) => r.key === 'president')!.want).toMatchObject({ key: 'goal' });
    for (const r of rel) expect(r.band).toBe(2);
  });
});

describe('reuniões com o técnico', () => {
  it('apoiar em público sobe a confiança, e a próxima reunião espera duas semanas', () => {
    const engine = hired();
    const opened = ok(engine.execute({ type: 'requestMeeting', topic: 'coachCheckIn' }));
    const meetingId = (opened.events[0] as { meetingId: string }).meetingId;
    const view = engine.query('meeting', { meetingId })!;
    expect(view.options).toEqual(['backPublicly', 'moreTime', 'ultimatum', 'askNeeds']);
    expect(view.speakerName).toBeTruthy();
    ok(engine.execute({ type: 'chooseOption', meetingId, option: 'backPublicly' }));
    const done = engine.query('meeting', { meetingId })!;
    expect(done.status).toBe('done');
    expect(done.effects).toContainEqual({ target: 'coach', delta: 8 });
    expect(engine.snapshot().career.relations.coach).toBe(58);
    expect(code(engine.execute({ type: 'chooseOption', meetingId, option: 'moreTime' }))).toBe('meetingClosed');
    expect(code(engine.execute({ type: 'requestMeeting', topic: 'coachCheckIn' }))).toBe('tooSoon');
  });

  it('cobrar resultado em 3 jogos: o prazo é avaliado depois do terceiro jogo', () => {
    const engine = hired();
    const meetingId = (ok(engine.execute({ type: 'requestMeeting', topic: 'coachCheckIn' })).events[0] as { meetingId: string }).meetingId;
    ok(engine.execute({ type: 'chooseOption', meetingId, option: 'ultimatum' }));
    expect(engine.snapshot().people.ultimatum).toEqual({ coachId: expect.any(String), matches: 0, points: 0 });
    let guard = 0;
    while (engine.snapshot().people.ultimatum && guard++ < 40) ok(engine.execute({ type: 'continue' }));
    const keys = engine.snapshot().people.messages.map((m) => m.key);
    expect(keys.some((k) => k === 'ultimatumMet' || k === 'ultimatumMissed')).toBe(true);
  });

  it('resposta inválida é recusada sem mudar nada', () => {
    const engine = hired();
    const meetingId = (ok(engine.execute({ type: 'requestMeeting', topic: 'coachCheckIn' })).events[0] as { meetingId: string }).meetingId;
    expect(code(engine.execute({ type: 'chooseOption', meetingId, option: 'blameCoach' }))).toBe('invalidOption');
    expect(engine.query('meeting', { meetingId })!.status).toBe('open');
  });
});

describe('demitir e contratar técnico', () => {
  it('demite pagando a multa, assume o auxiliar e contrata depois de entrevista', () => {
    const engine = hired();
    const before = engine.snapshot();
    const oldId = before.clubs[CAREER]!.coachId!;
    const cost = engine.query('coachOverview')!.releaseCost;
    expect(cost).toBeGreaterThan(0);
    ok(engine.execute({ type: 'fireCoach', interim: 'assistant' }));
    const after = engine.snapshot();
    const interim = after.coaches[after.clubs[CAREER]!.coachId!]!;
    expect(interim.interim).toBe(true);
    expect(after.coaches[oldId]!.clubId).toBeNull();
    expect(before.clubs[CAREER]!.finances.balance - after.clubs[CAREER]!.finances.balance).toBe(cost);
    expect(engine.query('summary').pending['coach']).toBeGreaterThanOrEqual(1);
    expect(code(engine.execute({ type: 'fireCoach', interim: 'youth' }))).toBe('coachIsInterim');

    // Candidato livre e modesto, com as respostas que mais combinam com ele.
    const candidate = engine
      .query('coachCandidates')
      .filter((c) => !c.club && c.reputation <= 60)
      .sort((a, b) => a.reputation - b.reputation)[0]!;
    expect(code(engine.execute({ type: 'hireCoach', coachId: candidate.id, wageWeekly: candidate.demand, years: 2 }))).toBe('interviewRequired');
    const meetingId = (ok(engine.execute({ type: 'startInterview', coachId: candidate.id })).events[0] as { meetingId: string }).meetingId;
    const coach = engine.snapshot().coaches[candidate.id]!;
    INTERVIEW_STEPS.forEach((options, step) => {
      const best = [...options].sort((a, b) => interviewFit(coach, step, b) - interviewFit(coach, step, a))[0]!;
      ok(engine.execute({ type: 'chooseOption', meetingId, option: best }));
    });
    const interview = engine.query('coachOverview')!.interview!;
    expect(interview.accepted).toBe(true);
    expect(code(engine.execute({ type: 'hireCoach', coachId: candidate.id, wageWeekly: cents(Math.floor(interview.demand * 0.5)), years: 2 }))).toBe('wageTooLow');
    ok(engine.execute({ type: 'hireCoach', coachId: candidate.id, wageWeekly: interview.demand, years: 2 }));
    const final = engine.snapshot();
    expect(final.clubs[CAREER]!.coachId).toBe(candidate.id);
    expect(final.coaches[candidate.id]!.contract!.wageWeekly).toBe(interview.demand);
    expect(final.coaches[interim.id]).toBeUndefined();
    expect(final.people.interview).toBeNull();
  });

  it('com técnico efetivo no cargo não há entrevista', () => {
    const engine = hired();
    const candidate = engine.query('coachCandidates')[0]!;
    expect(code(engine.execute({ type: 'startInterview', coachId: candidate.id }))).toBe('coachInPlace');
  });

  it('tirar técnico de outro clube paga a multa ao clube dele, que contrata um livre', () => {
    const engine = hired();
    ok(engine.execute({ type: 'fireCoach', interim: 'youth' }));
    const w = engine.snapshot();
    const target = Object.values(w.coaches).find((c) => c.clubId && c.clubId !== CAREER && !c.interim && c.reputation <= w.clubs[CAREER]!.reputation)!;
    const otherClub = target.clubId!;
    const meetingId = (ok(engine.execute({ type: 'startInterview', coachId: target.id })).events[0] as { meetingId: string }).meetingId;
    INTERVIEW_STEPS.forEach((options, step) => {
      const best = [...options].sort((a, b) => interviewFit(target, step, b) - interviewFit(target, step, a))[0]!;
      ok(engine.execute({ type: 'chooseOption', meetingId, option: best }));
    });
    const iv = engine.query('coachOverview')!.interview!;
    if (!iv.accepted) return; // recusa coberta pelas regras de interesse
    const before = engine.snapshot();
    ok(engine.execute({ type: 'hireCoach', coachId: target.id, wageWeekly: iv.demand, years: 1 }));
    const after = engine.snapshot();
    const buyout = iv.coach.buyout;
    expect(after.clubs[otherClub]!.finances.balance - before.clubs[otherClub]!.finances.balance).toBe(buyout);
    expect(after.clubs[otherClub]!.coachId).not.toBeNull();
    expect(after.clubs[otherClub]!.coachId).not.toBe(target.id);
  });
});

describe('funcionários', () => {
  it('dispensar paga a multa; contratar um livre preenche o cargo', () => {
    const engine = hired();
    const overview = engine.query('staff')!;
    const assistant = overview.areas.flatMap((a) => a.slots).find((s) => s.role === 'assistant')!.holder!;
    expect(code(engine.execute({ type: 'hireStaff', staffId: engine.query('staffCandidates', { role: 'assistant' })[0]!.id, years: 1 }))).toBe('roleFilled');
    const before = engine.snapshot().clubs[CAREER]!.finances.balance;
    ok(engine.execute({ type: 'fireStaff', staffId: assistant.id }));
    expect(before - engine.snapshot().clubs[CAREER]!.finances.balance).toBe(assistant.releaseCost);
    const candidate = engine.query('staffCandidates', { role: 'assistant' }).find((s) => s.wouldJoin)!;
    ok(engine.execute({ type: 'hireStaff', staffId: candidate.id, years: 2 }));
    const w = engine.snapshot();
    expect(w.staff[candidate.id]!.clubId).toBe(CAREER);
    expect(w.staff[candidate.id]!.contract!.wageWeekly).toBe(candidate.demand);
    expect(code(engine.execute({ type: 'fireStaff', staffId: Object.values(w.staff).find((s) => s.clubId && s.clubId !== CAREER)!.id }))).toBe('notOwnStaff');
  });

  it('profissional famoso demais recusa um clube pequeno', () => {
    const w = world();
    const free = Object.values(w.staff).find((s) => !s.clubId && s.role === 'analyst')!;
    free.reputation = 100;
    w.clubs[CAREER]!.reputation = 40;
    for (const s of Object.values(w.staff)) if (s.clubId === CAREER && s.role === 'analyst') s.clubId = null;
    const engine = hired(w);
    expect(code(engine.execute({ type: 'hireStaff', staffId: free.id, years: 1 }))).toBe('staffRefused');
  });

  it('a comissão técnica soma à qualidade do técnico na partida', () => {
    const w = world();
    const coach = w.coaches[w.clubs[CAREER]!.coachId!]!;
    for (const s of Object.values(w.staff)) if (s.clubId === CAREER && (s.role === 'assistant' || s.role === 'goalkeeperCoach')) s.level = 20;
    const engine = hired(w);
    const overview = engine.query('coachOverview')!;
    expect(overview.technical.find((s) => s.role === 'assistant')!.impact).toBeCloseTo(1.2);
    expect(coach.quality).toBeLessThan(20);
  });
});

describe('pedidos do técnico', () => {
  function withRequest(kind: 'staff' | 'signing', deadlineDays: number): Engine {
    const w = world();
    const coachId = w.clubs[CAREER]!.coachId!;
    // Sem preparador físico no clube, para o pedido poder ser atendido.
    for (const s of Object.values(w.staff)) if (s.clubId === CAREER && s.role === 'fitnessCoach') s.clubId = null;
    const engine = new Engine(w);
    ok(engine.execute({ type: 'takeJob', clubId: CAREER }));
    const snap = engine.snapshot();
    snap.people.requests.push({
      id: 'qx',
      kind,
      coachId,
      createdOn: snap.date,
      deadline: addDays(snap.date, deadlineDays),
      status: 'open',
      position: kind === 'signing' ? 'ST' : null,
      minAbility: kind === 'signing' ? 200 : null,
      playerId: null,
      staffRole: kind === 'staff' ? 'fitnessCoach' : null,
    });
    return new Engine(snap);
  }

  it('aceitar o pedido e cumprir: confiança sobe mais do que sem prometer', () => {
    const engine = withRequest('staff', 30);
    ok(engine.execute({ type: 'respondRequest', requestId: 'qx', action: 'accept' }));
    expect(code(engine.execute({ type: 'respondRequest', requestId: 'qx', action: 'refuse' }))).toBe('requestClosed');
    const trust = engine.snapshot().career.relations.coach;
    const candidate = engine.query('staffCandidates', { role: 'fitnessCoach' }).find((s) => s.level >= 9 && s.wouldJoin)!;
    ok(engine.execute({ type: 'hireStaff', staffId: candidate.id, years: 1 }));
    ok(engine.execute({ type: 'advanceDays', days: 1 }));
    const w = engine.snapshot();
    expect(w.people.requests.find((r) => r.id === 'qx')!.status).toBe('fulfilled');
    expect(w.career.relations.coach).toBeGreaterThanOrEqual(trust + TRUST.fulfilledPromised - 1);
  });

  it('prazo vencido derruba a confiança e avisa', () => {
    const engine = withRequest('signing', 1);
    const trust = engine.snapshot().career.relations.coach;
    ok(engine.execute({ type: 'advanceDays', days: 3 }));
    const w = engine.snapshot();
    expect(w.people.requests.find((r) => r.id === 'qx')!.status).toBe('failed');
    expect(w.career.relations.coach).toBeLessThan(trust);
    expect(w.people.messages.some((m) => m.key === 'requestFailed.signing')).toBe(true);
  });

  it('recusar custa pouco e fecha o pedido', () => {
    const engine = withRequest('signing', 30);
    ok(engine.execute({ type: 'respondRequest', requestId: 'qx', action: 'refuse' }));
    const w = engine.snapshot();
    expect(w.people.requests.find((r) => r.id === 'qx')!.status).toBe('refused');
    expect(w.career.relations.coach).toBe(50 + TRUST.refused);
  });
});

describe('agentes', () => {
  it('contratar o cliente de um agente melhora a relação com ele e paga comissão', () => {
    const engine = hired();
    const w = engine.snapshot();
    const free = Object.values(w.players).find((p) => !p.clubId && p.agentId)!;
    const agentId = free.agentId!;
    const before = engine.query('agent', { agentId })!;
    expect(before.relation).toBe(50);
    expect(before.clients.some((c) => c.id === free.id)).toBe(true);
    const started = ok(engine.execute({ type: 'startNegotiation', playerId: free.id, kind: 'transfer' }));
    const n = started.events.find((e) => e.type === 'negotiationUpdated') as { negotiationId: string; reaction: string };
    if (n.reaction === 'refused') return; // desinteresse coberto no mercado
    const neg = engine.snapshot().market.negotiations.find((x) => x.id === n.negotiationId)!;
    const balance = engine.snapshot().clubs[CAREER]!.finances.balance;
    const r = ok(
      engine.execute({
        type: 'submitTerms',
        negotiationId: neg.id,
        terms: { wageWeekly: neg.hidden.askWage, signingBonus: cents(0), years: neg.hidden.minYears, releaseClause: null },
      }),
    );
    expect(r.events.some((e) => e.type === 'transferCompleted')).toBe(true);
    expect(engine.query('agent', { agentId })!.relation).toBeGreaterThan(50);
    expect(balance - engine.snapshot().clubs[CAREER]!.finances.balance).toBeGreaterThan(0);
    // Mensagem da contratação já lida: foi ação do próprio diretor.
    expect(engine.query('inbox')[0]).toMatchObject({ key: 'signed', read: true });
  });

  it('o perfil do jogador mostra o agente', () => {
    const engine = hired();
    const p = Object.values(engine.snapshot().players).find((x) => x.agentId)!;
    expect(engine.query('player', { playerId: p.id })!.agent).toMatchObject({ id: p.agentId });
  });
});

describe('consequências', () => {
  it('presidente sem confiança: o diretor é demitido no dia seguinte', () => {
    const engine = hired();
    const snap = engine.snapshot();
    snap.career.relations.president = 0;
    const e = new Engine(snap);
    const r = ok(e.execute({ type: 'advanceDays', days: 1 }));
    expect(r.events.some((x) => x.type === 'directorFired')).toBe(true);
    const w = e.snapshot();
    expect(w.career.clubId).toBeNull();
    expect(w.people.messages.at(-1)).toMatchObject({ key: 'fired', important: true });
    // Depois do primeiro emprego, só por vaga ou proposta; o currículo registra a demissão.
    expect(e.execute({ type: 'takeJob', clubId: 'aurora' })).toMatchObject({ ok: false, error: { code: 'applyInstead' } });
    expect(w.career.profile.history.at(-1)).toMatchObject({ reason: 'fired' });
    expect(w.jobs.vacancies.some((v) => v.clubId === snap.career.clubId)).toBe(true);
  });

  it('uma temporada inteira: avaliação da diretoria, pedidos e reuniões aparecem', () => {
    const engine = hired(world('temporada'));
    let guard = 0;
    while (guard++ < 200) {
      const r = engine.execute({ type: 'continue' });
      if (!r.ok) break;
      if (!engine.snapshot().career.clubId) break;
    }
    const w = engine.snapshot();
    const keys = new Set(w.people.messages.map((m) => m.key));
    const fired = keys.has('fired');
    if (!fired) expect(w.people.reviewedSeason).toBe(2027);
    expect([...keys].some((k) => k.startsWith('request.'))).toBe(true);
    expect(w.people.weekly.length).toBeGreaterThan(1);
    // Clubes da IA também trocam de técnico quando vão mal.
    expect(Object.values(w.coaches).filter((c) => c.clubId).length).toBe(20);
  });
});

describe('save v4', () => {
  it('migra um save v3: funcionários, agentes e pessoas aparecem e o motor roda', () => {
    const w = world('migra') as unknown as Record<string, unknown> & WorldState;
    const v3 = structuredClone(w) as unknown as Record<string, unknown>;
    delete v3['staff'];
    delete v3['agents'];
    delete v3['people'];
    const career = v3['career'] as Record<string, unknown>;
    delete career['director'];
    delete career['goal'];
    delete career['hiredOn'];
    for (const p of Object.values(v3['players'] as Record<string, Record<string, unknown>>)) delete p['agentId'];
    const coaches = v3['coaches'] as Record<string, Record<string, unknown>>;
    for (const id of Object.keys(coaches)) {
      if (id.startsWith('cf')) delete coaches[id];
      else {
        delete coaches[id]!['style'];
        delete coaches[id]!['rigidity'];
        delete coaches[id]!['interim'];
      }
    }
    const opened = openSave({ format: SAVE_FORMAT_ID, formatVersion: 3, world: v3 });
    expect(opened.ok).toBe(true);
    if (!opened.ok) return;
    const migrated = opened.envelope.world as WorldState;
    expect(Object.keys(migrated.staff)).toEqual(Object.keys(w.staff));
    expect(Object.keys(migrated.agents)).toHaveLength(AGENT_COUNT);
    expect(migrated.people.messages).toEqual([]);
    const engine = new Engine(migrated);
    ok(engine.execute({ type: 'takeJob', clubId: CAREER }));
    ok(engine.execute({ type: 'advanceDays', days: 10 }));
    expect(engine.date).toBe(gameDate(2027, 1, 12));
  });
});
