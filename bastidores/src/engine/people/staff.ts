import { addDays, gameDate, toYmd, type GameDate } from '../core/gameDate';
import { cents, type Cents } from '../core/money';
import type { Rng } from '../core/rng';
import { personOrigin } from '../data/names';
import { STAFF_ROLES, type Staff, type StaffRole } from '../state/world';

/**
 * Funcionários (GDD 5.4). Nesta fase entram as áreas que já mexem no jogo:
 * comissão técnica, saúde, análise e scouting. Base, negócios e comunicação
 * chegam com os sistemas delas (Fases 4 e 6).
 */
export const STAFF_AREAS = {
  technical: ['assistant', 'fitnessCoach', 'goalkeeperCoach'],
  health: ['doctor', 'physio', 'psychologist'],
  analysis: ['analyst'],
  scouting: ['headScout'],
} as const satisfies Record<string, readonly StaffRole[]>;
export type StaffArea = keyof typeof STAFF_AREAS;

export function areaOf(role: StaffRole): StaffArea {
  for (const [area, roles] of Object.entries(STAFF_AREAS) as [StaffArea, readonly StaffRole[]][]) {
    if (roles.includes(role)) return area;
  }
  return 'technical';
}

/** Cargo vago conta como um profissional fraco: o trabalho é feito de qualquer jeito. */
export const EMPTY_LEVEL = 4;
export const FREE_STAFF_PER_ROLE = 5;
/** Nível mínimo que o técnico aceita quando pede um funcionário. */
export const REQUEST_STAFF_LEVEL = 9;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Efeito do nível no jogo: −0,6 (nível 4) a +1 (nível 20); 0 no nível 10. */
export function levelFactor(level: number | null): number {
  return ((level ?? EMPTY_LEVEL) - 10) / 10;
}

/** Salário semanal pedido: cresce com nível e reputação. */
export function staffWage(level: number, reputation: number): Cents {
  const euros = 300 + level * level * 18 + reputation * 25;
  return cents(Math.round(euros / 50) * 50 * 100);
}

export interface StaffEffects {
  /** Soma à qualidade do técnico na partida (comissão técnica). */
  readonly coachBonus: number;
  /** Pontos de condição física recuperados a mais por dia. */
  readonly recoveryBonus: number;
  /** Multiplicador da duração das lesões (médico e fisioterapeuta). */
  readonly injuryMultiplier: number;
  /** Moral somada por semana (psicólogo). */
  readonly weeklyMorale: number;
  /** Multiplicador do conhecimento ganho vendo jogos (analista). */
  readonly matchKnowledge: number;
  /** Dias de uma missão de observação (chefe de scouting). */
  readonly missionDays: number;
}

export function staffEffects(level: (role: StaffRole) => number | null): StaffEffects {
  const f = (role: StaffRole) => levelFactor(level(role));
  return {
    coachBonus: 1.2 * f('assistant') + 0.6 * f('goalkeeperCoach'),
    recoveryBonus: 1.5 * f('fitnessCoach'),
    injuryMultiplier: clamp(1 - 0.15 * f('doctor') - 0.1 * f('physio'), 0.7, 1.2),
    weeklyMorale: Math.round(2 * f('psychologist')),
    matchKnowledge: clamp(1 + 0.5 * f('analyst'), 0.7, 1.5),
    missionDays: clamp(Math.round(7 * (1 - 0.3 * f('headScout'))), 4, 9),
  };
}

export interface StaffGenContext {
  readonly rng: Rng;
  readonly today: GameDate;
  readonly clubId: string | null;
  readonly clubReputation: number;
  readonly nextId: () => string;
  readonly nation?: string | undefined;
}

export function generateStaff(ctx: StaffGenContext, role: StaffRole): Staff {
  const { rng, today } = ctx;
  const { nationality, pool } = personOrigin(rng, ctx.nation, 0.9);
  const age = rng.int(28, 64);
  const level = clamp(Math.round(rng.normal(5 + ctx.clubReputation / 11, 2.5)), 3, 19);
  const reputation = clamp(Math.round(ctx.clubReputation * 0.7 + level * 1.5 + rng.normal(0, 6)), 5, 95);
  return {
    id: ctx.nextId(),
    firstName: rng.pick(pool.first),
    lastName: rng.pick(pool.last),
    birthDate: addDays(today, -(age * 365 + rng.int(0, 364))),
    nationality,
    role,
    level,
    reputation,
    clubId: ctx.clubId,
    contract: ctx.clubId
      ? { wageWeekly: staffWage(level, reputation), endDate: gameDate(toYmd(today).year + rng.int(0, 2), 12, 31), releaseClause: null }
      : null,
  };
}

/** Quadro de um clube: clubes maiores preenchem mais cargos. */
export function generateClubStaff(ctx: StaffGenContext): Staff[] {
  const fill = 0.45 + ctx.clubReputation / 180;
  return STAFF_ROLES.filter((role) => role === 'assistant' || ctx.rng.chance(fill)).map((role) => generateStaff(ctx, role));
}

/** Profissionais sem clube, por cargo, para contratar. */
export function generateFreeStaff(rng: Rng, today: GameDate, nextId: () => string, nations?: readonly string[]): Staff[] {
  const out: Staff[] = [];
  for (const role of STAFF_ROLES) {
    for (let i = 0; i < FREE_STAFF_PER_ROLE; i++) {
      out.push(generateStaff({ rng, today, clubId: null, clubReputation: rng.int(20, 75), nextId, nation: nations ? nations[i % nations.length] : undefined }, role));
    }
  }
  return out;
}

/** Só aceita clube cuja reputação não esteja muito abaixo da dele. */
export function staffWouldJoin(staff: Pick<Staff, 'reputation'>, clubReputation: number): boolean {
  return staff.reputation <= clubReputation + 25;
}
