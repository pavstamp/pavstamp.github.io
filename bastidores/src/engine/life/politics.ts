import { addDays, gameDate, toYmd, type GameDate } from '../core/gameDate';
import { cents, type Cents } from '../core/money';
import type { Rng } from '../core/rng';
import { NAME_POOLS } from '../data/names';
import {
  FAN_GROUPS,
  PRESIDENT_PROFILES,
  type ApprovalKind,
  type BoardGoal,
  type Candidate,
  type Club,
  type FanGroup,
  type FansState,
  type PoliticsState,
  type PresidentProfile,
} from '../state/world';

/**
 * Política do clube e torcida (GDD 7.1 e 7.2): presidente com perfil,
 * conselho dividido em situação e oposição, aprovações de gastos grandes,
 * eleições a cada 3 anos nos clubes associativos, metas desejadas e os
 * perfis e expectativas da torcida.
 */
export const ELECTION_YEARS = 3;
/** A campanha começa este número de dias antes da eleição. */
export const CAMPAIGN_DAYS = 45;
/** Transferência acima desta parte do orçamento vai ao conselho (com autonomia cortada, metade). */
export const TRANSFER_APPROVAL_SHARE = 0.4;
export const MIN_TRANSFER_APPROVAL = cents(50_000_000);
/** Obra acima disto (ou de 25% do caixa) vai ao conselho. */
export const MIN_WORK_APPROVAL = cents(100_000_000);
/** Confiança do presidente abaixo da qual ele corta a autonomia do diretor; acima de RESTORE volta. */
export const AUTONOMY_CUT = 20;
export const AUTONOMY_RESTORE = 35;
/** Humor da torcida abaixo do qual pode haver protesto. */
export const PROTEST_MOOD = 25;
export const PROTEST_GAP_DAYS = 28;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

function personName(rng: Rng, nation: string): { firstName: string; lastName: string } {
  const pool = NAME_POOLS[nation] ?? NAME_POOLS['BRA']!;
  return { firstName: rng.pick(pool.first), lastName: rng.pick(pool.last) };
}

/** Data da próxima eleição: fim de ano no Brasil, meio de ano na Europa. */
export function electionDate(nation: string, year: number): GameDate {
  return nation === 'BRA' ? gameDate(year, 12, 5) : gameDate(year, 6, 20);
}

export function initialPolitics(rng: Rng, club: Club, today: GameDate): PoliticsState {
  const { year } = toYmd(today);
  const first = electionDate(club.nation, year);
  const offset = rng.int(first > addDays(today, CAMPAIGN_DAYS + 30) ? 0 : 1, ELECTION_YEARS - 1);
  return {
    president: { ...personName(rng, club.nation), profile: rng.pick(PRESIDENT_PROFILES), since: addDays(today, -rng.int(100, 900)) },
    situationPct: rng.int(50, 68),
    nextElection: club.model === 'association' ? electionDate(club.nation, year + offset) : null,
    campaign: null,
    goals: [],
    goalSeason: null,
    approvals: [],
    autonomyCut: false,
  };
}

/** Candidatos: a situação (o presidente) e um nome da oposição com outro perfil. */
export function campaignCandidates(rng: Rng, politics: PoliticsState, nation: string, nextId: () => string): Candidate[] {
  const p = politics.president;
  const other = rng.pick(PRESIDENT_PROFILES.filter((x) => x !== p.profile));
  return [
    { id: nextId(), firstName: p.firstName, lastName: p.lastName, profile: p.profile, incumbent: true },
    { id: nextId(), ...personName(rng, nation), profile: other, incumbent: false },
  ];
}

/** Chance de a oposição vencer: torcida insatisfeita e conselho dividido a favorecem. */
export function oppositionChance(situationPct: number, fansMood: number, presidentTrust: number): number {
  return clamp(0.45 + (50 - situationPct) / 80 + (50 - fansMood) / 120 + (50 - presidentTrust) / 300, 0.1, 0.9);
}

/** Quanto o conselho precisa aprovar: nulo se o valor está dentro da autonomia do diretor. */
export function needsApproval(kind: ApprovalKind, amount: Cents, ctx: { transferBudget: Cents; balance: Cents; autonomyCut: boolean }): boolean {
  const cut = ctx.autonomyCut ? 0.5 : 1;
  switch (kind) {
    case 'transfer':
      return amount > Math.max(MIN_TRANSFER_APPROVAL * cut, ctx.transferBudget * TRANSFER_APPROVAL_SHARE * cut);
    case 'loan':
      return true;
    case 'work':
      return amount > Math.max(MIN_WORK_APPROVAL * cut, Math.max(0, ctx.balance) * 0.25 * cut);
  }
}

const PROFILE_BIAS: Readonly<Record<PresidentProfile, Readonly<Record<ApprovalKind, number>>>> = {
  vain: { transfer: 0.1, loan: 0, work: 0.15 },
  austere: { transfer: -0.15, loan: -0.2, work: -0.1 },
  ambitious: { transfer: 0.12, loan: 0.05, work: 0.08 },
  populist: { transfer: 0.08, loan: 0, work: -0.05 },
};

/** Chance de o conselho aprovar: relação com o conselho, maioria, perfil do presidente e caixa. */
export function approvalChance(kind: ApprovalKind, ctx: { board: number; situationPct: number; profile: PresidentProfile; balance: Cents }): number {
  const cash = ctx.balance < 0 ? -0.2 : 0;
  return clamp(0.3 + (ctx.board / 100) * 0.55 + (ctx.situationPct - 50) / 200 + PROFILE_BIAS[ctx.profile][kind] + cash, 0.1, 0.95);
}

/** Maioria no conselho caminha para o humor da torcida e a relação com o diretor. */
export function situationTarget(fansMood: number, board: number): number {
  return clamp(30 + fansMood * 0.4 + board * 0.2, 15, 85);
}

/** Metas desejadas da temporada pelo perfil do presidente (duas). */
export function desiredGoalKinds(rng: Rng, profile: PresidentProfile): BoardGoal['kind'][] {
  const byProfile: Readonly<Record<PresidentProfile, readonly BoardGoal['kind'][]>> = {
    vain: ['upgradeFacility', 'cupRun', 'revealYouth'],
    austere: ['cutWages', 'positiveBalance', 'revealYouth'],
    ambitious: ['cupRun', 'upgradeFacility', 'positiveBalance'],
    populist: ['revealYouth', 'cupRun', 'cutWages'],
  };
  const pool = [...byProfile[profile]];
  const first = pool.splice(rng.int(0, 1), 1)[0]!;
  return [first, rng.pick(pool)];
}

/** Perfis de torcida (%): clubes associativos têm mais organizada; grandes, mais corporativa. */
export function initialFans(rng: Rng, club: Club): FansState {
  const raw: Record<FanGroup, number> = {
    organized: 14 + (club.model === 'association' ? 8 : 0) + rng.int(-4, 4) + (club.nation === 'BRA' ? 6 : 0),
    loyal: 24 + rng.int(-5, 5),
    family: 18 + rng.int(-4, 4),
    casual: 22 + rng.int(-5, 5),
    corporate: 4 + Math.round(club.reputation / 10) + (club.nation === 'BRA' ? 0 : 4),
  };
  const total = FAN_GROUPS.reduce((s, g) => s + raw[g], 0);
  const groups = {} as Record<FanGroup, number>;
  let used = 0;
  for (const g of FAN_GROUPS) {
    groups[g] = Math.round((raw[g] / total) * 100);
    used += groups[g];
  }
  groups.loyal += 100 - used;
  return { groups, expectations: [], lastProtest: null };
}

/** Chance semanal de protesto: maior com torcida organizada forte. */
export function protestChance(fansMood: number, organizedPct: number): number {
  if (fansMood >= PROTEST_MOOD) return 0;
  return clamp(0.2 + organizedPct / 100 + (PROTEST_MOOD - fansMood) / 50, 0, 0.8);
}
