import { describe, expect, it } from 'vitest';
import { addDays, gameDate } from '../core/gameDate';
import { cents } from '../core/money';
import { Rng } from '../core/rng';
import type { CareerState, CoachRequest, Player, Staff } from '../state/world';
import { emptyPeople } from '../world/peopleInit';
import { agentFee, agentInterestBonus, assignAgents, commissionPct, generateAgents } from './agents';
import { coachBuyout, coachReleaseCost, COACH_BUYOUT_WEEKS, INTERVIEW_STEPS, interviewFit, interviewInterest } from './coaches';
import { isValidOption, resolveOption } from './meetings';
import { band, goalPosition, LOG_LIMIT, scaled, shift, snapshotWeek, WEEKLY_POINTS } from './relations';
import { isFulfilled, marketDeadline, REQUEST_DAYS } from './requests';
import { EMPTY_LEVEL, levelFactor, staffEffects, staffWage, staffWouldJoin } from './staff';

const TODAY = gameDate(2027, 3, 1);
const DIRECTOR = { negotiation: 10, talent: 10, finance: 10, relationships: 10, communication: 10, politics: 10, network: 10 };

function career(): CareerState {
  return {
    profile: {
      firstName: 'A',
      lastName: 'B',
      nickname: null,
      birthDate: gameDate(1980, 1, 1),
      nationality: 'BRA',
      background: 'none',
      reputation: 50,
      xp: {},
      savings: cents(0),
      contract: null,
      history: [],
      course: null,
      coursesDone: [],
      ignoreReputation: true,
    },
    clubId: 'x',
    daysPlayed: 0,
    relations: { president: 50, coach: 50, dressingRoom: 50, fans: 50, board: 50 },
    director: { ...DIRECTOR },
    goal: null,
    hiredOn: null,
  };
}

describe('funcionários (GDD 5.4)', () => {
  it('cargo vago conta como nível baixo; nível 10 é neutro', () => {
    expect(levelFactor(null)).toBeCloseTo((EMPTY_LEVEL - 10) / 10);
    expect(levelFactor(10)).toBe(0);
    expect(levelFactor(20)).toBe(1);
  });

  it('bons profissionais melhoram time, recuperação, lesões, moral e scouting', () => {
    const empty = staffEffects(() => null);
    const great = staffEffects(() => 20);
    expect(empty.coachBonus).toBeLessThan(0);
    expect(great.coachBonus).toBeGreaterThan(0);
    expect(great.recoveryBonus).toBeGreaterThan(empty.recoveryBonus);
    expect(great.injuryMultiplier).toBeLessThan(1);
    expect(empty.injuryMultiplier).toBeGreaterThan(1);
    expect(great.weeklyMorale).toBeGreaterThan(0);
    expect(great.matchKnowledge).toBeGreaterThan(empty.matchKnowledge);
    expect(great.missionDays).toBeLessThan(empty.missionDays);
    expect(staffEffects(() => 10)).toMatchObject({ coachBonus: 0, recoveryBonus: 0, injuryMultiplier: 1, weeklyMorale: 0, missionDays: 7 });
  });

  it('salário cresce com nível e reputação, sempre em centavos inteiros', () => {
    expect(staffWage(15, 50)).toBeGreaterThan(staffWage(8, 50));
    expect(staffWage(10, 80)).toBeGreaterThan(staffWage(10, 20));
    expect(Number.isInteger(staffWage(13, 47))).toBe(true);
  });

  it('profissional muito mais famoso que o clube não aceita', () => {
    expect(staffWouldJoin({ reputation: 60 }, 40)).toBe(true);
    expect(staffWouldJoin({ reputation: 80 }, 40)).toBe(false);
  });
});

describe('agentes (GDD 5.5)', () => {
  it('relação boa baixa a comissão; limites de 2% a 10%', () => {
    const agent = { greed: 12 };
    expect(commissionPct(agent, 90)).toBeLessThan(commissionPct(agent, 50));
    expect(commissionPct(agent, 10)).toBeGreaterThan(commissionPct(agent, 50));
    expect(commissionPct({ greed: 20 }, 0)).toBe(10);
    expect(commissionPct({ greed: 1 }, 100)).toBe(2);
  });

  it('comissão: percentual sobre a taxa e o primeiro ano de salário', () => {
    expect(agentFee(5, cents(1_000_000_00), cents(10_000_00))).toBe(cents(Math.round((1_000_000_00 + 52 * 10_000_00) * 0.05)));
    expect(agentFee(5, cents(0), null)).toBe(0);
  });

  it('a relação com o agente muda o interesse do cliente em até 10 pontos', () => {
    expect(agentInterestBonus(50)).toBe(0);
    expect(agentInterestBonus(100)).toBe(10);
    expect(agentInterestBonus(0)).toBe(-10);
  });

  it('agentes grandes ficam com os melhores; alguns jogadores não têm agente', () => {
    const rng = Rng.fromSeed('agentes');
    const agents = generateAgents(rng);
    const players = Array.from({ length: 600 }, (_, i) => ({ id: `p${i}`, ability: 60 + (i % 100), agentId: null }) as unknown as Player);
    assignAgents(rng, players, agents);
    const none = players.filter((p) => !p.agentId).length;
    expect(none).toBeGreaterThan(20);
    expect(none).toBeLessThan(150);
    const size = new Map(agents.map((a) => [a.id, a.size]));
    const avg = (s: string) => {
      const list = players.filter((p) => p.agentId && size.get(p.agentId) === s);
      return list.reduce((t, p) => t + p.ability, 0) / list.length;
    };
    expect(avg('large')).toBeGreaterThan(avg('small'));
  });
});

describe('técnico (GDD 5.3)', () => {
  const contract = { wageWeekly: cents(100_000_00), endDate: addDays(TODAY, 70), releaseClause: null };

  it('demitir custa metade dos salários restantes', () => {
    expect(coachReleaseCost({ contract }, TODAY)).toBe(cents(10 * 100_000_00 * 0.5));
    expect(coachReleaseCost({ contract: null }, TODAY)).toBe(0);
  });

  it('tirar de outro clube custa 26 semanas de salário; livre não custa', () => {
    expect(coachBuyout({ contract, clubId: 'y' })).toBe(cents(COACH_BUYOUT_WEEKS * 100_000_00));
    expect(coachBuyout({ contract: null, clubId: null })).toBe(0);
  });

  it('a entrevista premia respostas que combinam com o perfil', () => {
    const youth = { reputation: 50, youthFocus: 16, temperament: 8, rigidity: 8 };
    const veteran = { reputation: 70, youthFocus: 4, temperament: 16, rigidity: 16 };
    expect(interviewFit(youth, 0, 'develop')).toBeGreaterThan(interviewFit(veteran, 0, 'develop'));
    expect(interviewFit(youth, 1, 'youth')).toBeGreaterThan(interviewFit(veteran, 1, 'youth'));
    expect(interviewFit(veteran, 2, 'demand')).toBeGreaterThan(interviewFit(youth, 2, 'demand'));
    // Resposta fora da etapa não vale nada.
    expect(interviewFit(youth, 0, 'youth')).toBe(0);
    expect(INTERVIEW_STEPS).toHaveLength(3);
  });

  it('interesse cai quando o técnico é muito maior que o clube', () => {
    expect(interviewInterest(80, 40, 20)).toBeLessThan(interviewInterest(40, 40, 20));
    expect(interviewInterest(40, 40, 20)).toBe(60);
  });
});

describe('reuniões (GDD 9.3)', () => {
  it('só aceita respostas da etapa e do assunto', () => {
    expect(isValidOption('coachCheckIn', 0, 'ultimatum')).toBe(true);
    expect(isValidOption('coachCheckIn', 0, 'blameCoach')).toBe(false);
    expect(isValidOption('interview', 1, 'trust')).toBe(true);
    expect(isValidOption('interview', 3, 'trust')).toBe(false);
  });

  it('cobrar um técnico de pavio curto custa mais confiança', () => {
    const calm = resolveOption('coachCheckIn', 'ultimatum', { director: DIRECTOR, temperament: 6, badRun: false });
    const fiery = resolveOption('coachCheckIn', 'ultimatum', { director: DIRECTOR, temperament: 16, badRun: false });
    const coach = (r: typeof calm) => r.effects.find((e) => e.target === 'coach')!.delta;
    expect(coach(fiery)).toBeLessThan(coach(calm));
    expect(calm.action).toBe('ultimatum');
  });

  it('o atributo Relacionamento do diretor amplia ganhos e reduz perdas', () => {
    const good = resolveOption('coachCheckIn', 'backPublicly', { director: { ...DIRECTOR, relationships: 20 }, temperament: 10, badRun: false });
    const poor = resolveOption('coachCheckIn', 'backPublicly', { director: { ...DIRECTOR, relationships: 1 }, temperament: 10, badRun: false });
    expect(good.effects[0]!.delta).toBeGreaterThan(poor.effects[0]!.delta);
    expect(scaled(-10, 20)).toBeGreaterThan(scaled(-10, 1));
  });

  it('apoiar em público com o time mal irrita torcida e presidente', () => {
    const r = resolveOption('coachPressure', 'backPublicly', { director: DIRECTOR, temperament: 10, badRun: true });
    expect(r.effects.map((e) => e.target).sort()).toEqual(['coach', 'fans', 'president']);
  });
});

describe('relações (GDD 7.6)', () => {
  it('mudança limitada a 0–100 e registrada com motivo', () => {
    const c = career();
    const people = emptyPeople();
    expect(shift(c, people, TODAY, 'fans', 70, 'win')).toBe(50);
    expect(c.relations.fans).toBe(100);
    expect(shift(c, people, TODAY, 'fans', 5, 'win')).toBe(0);
    expect(people.relationLog).toEqual([{ date: TODAY, key: 'fans', delta: 50, reason: 'win', params: {} }]);
  });

  it('o registro e as fotos semanais têm tamanho limitado', () => {
    const c = career();
    const people = emptyPeople();
    for (let i = 0; i < LOG_LIMIT + 20; i++) shift(c, people, TODAY, 'coach', i % 2 ? 1 : -1, 'x');
    expect(people.relationLog).toHaveLength(LOG_LIMIT);
    for (let i = 0; i < 12; i++) snapshotWeek(c, people, addDays(TODAY, i * 7));
    expect(people.weekly).toHaveLength(WEEKLY_POINTS);
  });

  it('cinco faixas: hostil a aliado', () => {
    expect([0, 19, 20, 50, 79, 80, 100].map(band)).toEqual([0, 0, 1, 2, 3, 4, 4]);
  });

  it('meta de posição por expectativa numa liga de 20 com 4 rebaixados', () => {
    expect(goalPosition('title', 20, 4)).toBe(1);
    expect(goalPosition('continental', 20, 4)).toBe(6);
    expect(goalPosition('topHalf', 20, 4)).toBe(10);
    expect(goalPosition('midTable', 20, 4)).toBe(14);
    expect(goalPosition('survival', 20, 4)).toBe(16);
  });
});

describe('pedidos do técnico', () => {
  it('prazo: fim da janela aberta, da próxima se abrir logo, ou 45 dias', () => {
    const closes = gameDate(2027, 3, 7);
    expect(marketDeadline(TODAY, { open: true, closesOn: closes, opensOn: null }, null)).toBe(closes);
    const opens = addDays(TODAY, 30);
    const nextClose = addDays(TODAY, 60);
    expect(marketDeadline(TODAY, { open: false, closesOn: null, opensOn: opens }, nextClose)).toBe(nextClose);
    expect(marketDeadline(TODAY, { open: false, closesOn: null, opensOn: addDays(TODAY, 120) }, null)).toBe(addDays(TODAY, REQUEST_DAYS));
  });

  const base: CoachRequest = {
    id: 'q1',
    kind: 'signing',
    coachId: 'c1',
    createdOn: TODAY,
    deadline: addDays(TODAY, 30),
    status: 'open',
    position: 'ST',
    minAbility: 120,
    playerId: null,
    staffRole: null,
  };
  const player = (over: Partial<Player>) => ({ id: 'p1', clubId: 'x', positions: ['ST'], ability: 130, loan: null, ...over }) as Player;

  it('reforço: só conta quem chegou depois do pedido, na posição e no nível', () => {
    const ctx = (p: Player, date = TODAY) => ({
      careerClubId: 'x',
      players: { p1: p },
      transfers: [{ date, playerId: 'p1', fromClubId: 'y', toClubId: 'x', kind: 'transfer' as const, fee: cents(1) }],
      staffInRole: () => null,
    });
    expect(isFulfilled(base, ctx(player({})))).toBe(true);
    expect(isFulfilled(base, ctx(player({ ability: 100 })))).toBe(false);
    expect(isFulfilled(base, ctx(player({ positions: ['CB'] })))).toBe(false);
    expect(isFulfilled(base, ctx(player({}), addDays(TODAY, -1)))).toBe(false);
  });

  it('venda: atendido quando o jogador sai; funcionário: cargo com nível suficiente', () => {
    const sale = { ...base, kind: 'sale' as const, playerId: 'p1' };
    const ctx = (p: Player, staff: Partial<Staff> | null = null) => ({
      careerClubId: 'x',
      players: { p1: p },
      transfers: [],
      staffInRole: () => staff as Staff | null,
    });
    expect(isFulfilled(sale, ctx(player({})))).toBe(false);
    expect(isFulfilled(sale, ctx(player({ clubId: 'y' })))).toBe(true);
    const staffReq = { ...base, kind: 'staff' as const, staffRole: 'fitnessCoach' as const };
    expect(isFulfilled(staffReq, ctx(player({}), null))).toBe(false);
    expect(isFulfilled(staffReq, ctx(player({}), { level: 5 }))).toBe(false);
    expect(isFulfilled(staffReq, ctx(player({}), { level: 12 }))).toBe(true);
  });
});
