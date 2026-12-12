import type { GameDate } from '../core/gameDate';
import { cents, type Cents } from '../core/money';
import type { Rng } from '../core/rng';
import type { Formation, Position, SimParams } from '../data/schemas';
import { positionalRating, sectorOf } from '../people/ability';
import type { Club, Coach, INJURY_KINDS, MatchReport, Player, Side } from '../state/world';
import { pickLineup, type Lineup } from './lineup';

/**
 * Simulação estatística em blocos de 5 minutos (GDD 8.1). Cada bloco sorteia
 * finalizações por Poisson; cada finalização tem um xG e vira gol com essa
 * probabilidade. Cartões, lesões e substituições também acontecem por bloco.
 * Puro: recebe tudo o que precisa e devolve a súmula mais os efeitos.
 */
export const BLOCKS = 18;
export const BLOCK_MINUTES = 5;
export const MAX_SUBS = 5;
const SUB_WINDOWS = [12, 14, 16] as const; // início dos blocos 60', 70', 80'
/** Fração das finalizações que são pênaltis (~0,25 por jogo). */
const PENALTY_SHARE = 0.011;
const PENALTY_XG = 0.76;

export interface TeamInput {
  readonly club: Club;
  readonly coach: Coach | null;
  readonly squad: readonly Player[];
  /** Escalação já definida; se ausente, o técnico escolhe. */
  readonly lineup?: Lineup;
  /** Jogadores a quem o diretor prometeu minutos e o técnico aceitou olhar com carinho. */
  readonly favored?: ReadonlySet<string> | undefined;
}

export interface MatchInput {
  readonly fixtureId: string;
  readonly date: GameDate;
  readonly home: TeamInput;
  readonly away: TeamInput;
  readonly params: SimParams;
  /** Procura (0 a 1) e preço do ingresso vindos das finanças; sem isso, a fórmula antiga. */
  readonly crowd?: { readonly demand: number; readonly ticketCents: Cents } | undefined;
}

export interface MatchEffects {
  /** Condição física ao apitar o fim, por jogador que entrou em campo. */
  readonly conditionAfter: Readonly<Record<string, number>>;
}

export interface MatchResult {
  readonly report: MatchReport;
  readonly effects: MatchEffects;
}

interface OnPitch {
  readonly player: Player;
  slot: Position;
  readonly startMinute: number;
  endMinute: number | null;
  condition: number;
  yellows: number;
  sentOff: boolean;
  goals: number;
  assists: number;
}

interface TeamState {
  readonly side: Side;
  readonly input: TeamInput;
  readonly formation: Formation;
  readonly everyone: OnPitch[];
  bench: Player[];
  subsUsed: number;
  shots: number;
  onTarget: number;
  xg: number;
  goals: number;
}

const INJURY_DAYS: Readonly<Record<(typeof INJURY_KINDS)[number], readonly [number, number, number]>> = {
  // [mínimo, máximo, peso]
  bruise: [3, 10, 40],
  muscle: [7, 21, 28],
  hamstring: [14, 35, 16],
  ankle: [10, 40, 11],
  knee: [30, 120, 5],
};

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

function active(team: TeamState): OnPitch[] {
  return team.everyone.filter((p) => p.endMinute === null);
}

function effective(p: OnPitch): number {
  const fitness = 0.8 + (p.condition / 100) * 0.2;
  const morale = 0.96 + (p.player.morale / 100) * 0.08;
  return positionalRating(p.player, p.slot) * fitness * morale;
}

const ATTACK_WEIGHT = { GK: 0, DF: 0.3, MF: 0.8, FW: 1.2 } as const;
const DEFENCE_WEIGHT = { GK: 1.4, DF: 1.1, MF: 0.6, FW: 0.15 } as const;

/** Força de ataque, defesa e meio-campo com quem está em campo agora. */
export function teamStrength(team: { players: readonly { rating: number; slot: Position }[]; coachQuality: number }) {
  let att = 0;
  let attW = 0;
  let def = 0;
  let defW = 0;
  let mid = 0;
  let midN = 0;
  for (const { rating, slot } of team.players) {
    const sector = sectorOf(slot);
    att += rating * ATTACK_WEIGHT[sector];
    attW += ATTACK_WEIGHT[sector];
    def += rating * DEFENCE_WEIGHT[sector];
    defW += DEFENCE_WEIGHT[sector];
    if (sector === 'MF') {
      mid += rating;
      midN++;
    }
  }
  // Menos jogadores = média menor: um a menos pesa como ~1 ponto de atributo.
  const shortBy = Math.max(0, 11 - team.players.length);
  const coach = (team.coachQuality - 10) * 0.06;
  return {
    attack: (attW ? att / attW : 1) - shortBy * 0.9 + coach,
    defence: (defW ? def / defW : 1) - shortBy * 0.9 + coach,
    midfield: (midN ? mid / midN : 8) - shortBy * 0.6,
  };
}

function strengthOf(team: TeamState) {
  return teamStrength({
    players: active(team).map((p) => ({ rating: effective(p), slot: p.slot })),
    coachQuality: team.input.coach?.quality ?? 10,
  });
}

function weightedPick<T>(rng: Rng, items: readonly T[], weight: (t: T) => number): T | null {
  const pairs = items.map((t) => [t, Math.max(0, weight(t))] as const).filter(([, w]) => w > 0);
  if (pairs.length === 0) return null;
  return rng.weighted(pairs);
}

const SCORER_SLOT: Readonly<Record<Position, number>> = { GK: 0, CB: 0.7, RB: 0.5, LB: 0.5, DM: 0.6, CM: 1.3, AM: 2.8, RW: 3, LW: 3, ST: 6 };
const ASSIST_SLOT: Readonly<Record<Position, number>> = { GK: 0.05, CB: 0.4, RB: 1.5, LB: 1.5, DM: 1, CM: 2.4, AM: 4, RW: 3.4, LW: 3.4, ST: 2 };
const FOUL_SLOT: Readonly<Record<Position, number>> = { GK: 0.15, CB: 1.6, RB: 1.3, LB: 1.3, DM: 1.8, CM: 1.2, AM: 0.8, RW: 0.7, LW: 0.7, ST: 0.8 };

function fatiguePerBlock(p: OnPitch): number {
  return 1.05 + (20 - p.player.attributes.stamina) * 0.055 + (p.slot === 'GK' ? -0.8 : 0);
}

export function simulateMatch(input: MatchInput, rng: Rng): MatchResult {
  const { params } = input;
  const teams = (['home', 'away'] as const).map((side): TeamState => {
    const team = input[side];
    const lineup = team.lineup ?? pickLineup(team.squad, team.coach, input.date, team.favored);
    const byId = new Map(team.squad.map((p) => [p.id, p]));
    const everyone = lineup.starters.flatMap(({ playerId, slot }) => {
      const player = byId.get(playerId);
      if (!player) return [];
      const entry: OnPitch = { player, slot, startMinute: 0, endMinute: null, condition: player.condition, yellows: 0, sentOff: false, goals: 0, assists: 0 };
      return [entry];
    });
    const bench = lineup.bench.flatMap((id) => {
      const p = byId.get(id);
      return p ? [p] : [];
    });
    return { side, input: team, formation: lineup.formation, everyone, bench, subsUsed: 0, shots: 0, onTarget: 0, xg: 0, goals: 0 };
  }) as [TeamState, TeamState];

  const report: Pick<MatchReport, 'goals' | 'cards' | 'injuries' | 'subs'> = { goals: [], cards: [], injuries: [], subs: [] };
  let possessionSum = 0;

  const substitute = (team: TeamState, off: OnPitch, minute: number) => {
    if (team.subsUsed >= MAX_SUBS) return false;
    let best: Player | null = null;
    let bestScore = -Infinity;
    for (const candidate of team.bench) {
      const s = positionalRating(candidate, off.slot) * (0.8 + (candidate.condition / 100) * 0.2);
      if (s > bestScore) {
        bestScore = s;
        best = candidate;
      }
    }
    if (!best) return false;
    const incoming = best;
    team.bench = team.bench.filter((p) => p.id !== incoming.id);
    off.endMinute = minute;
    team.everyone.push({ player: incoming, slot: off.slot, startMinute: minute, endMinute: null, condition: incoming.condition, yellows: 0, sentOff: false, goals: 0, assists: 0 });
    team.subsUsed++;
    report.subs.push({ minute, side: team.side, offId: off.player.id, onId: incoming.id });
    return true;
  };

  const yellowsPerBlock = params.yellowsPerTeam / BLOCKS;
  const redPerBlock = params.redChancePerTeam / BLOCKS;
  const injuryPerBlock = params.injuryChancePerPlayer / BLOCKS;

  for (let block = 0; block < BLOCKS; block++) {
    const minuteFrom = block * BLOCK_MINUTES;
    const minuteOf = () => minuteFrom + rng.int(1, BLOCK_MINUTES);
    const strengths = teams.map(strengthOf) as [ReturnType<typeof strengthOf>, ReturnType<typeof strengthOf>];

    const midDiff = strengths[0].midfield - strengths[1].midfield;
    possessionSum += clamp(50 + midDiff * 2.6 + 1.5, 28, 72);

    // Substituições planejadas pelo técnico nas janelas.
    if ((SUB_WINDOWS as readonly number[]).includes(block)) {
      for (const team of teams) {
        const tired = active(team)
          .filter((p) => p.slot !== 'GK' && p.startMinute === 0)
          .sort((a, b) => a.condition - b.condition);
        const want = block === SUB_WINDOWS[0] ? 2 : block === SUB_WINDOWS[1] ? 2 : 1;
        for (const p of tired.slice(0, want)) {
          if (p.condition < 78 || rng.chance(0.35)) substitute(team, p, minuteFrom);
        }
      }
    }

    for (let t = 0; t < 2; t++) {
      const team = teams[t] as TeamState;
      const opp = teams[1 - t] as TeamState;
      const mine = strengths[t] as (typeof strengths)[0];
      const theirs = strengths[1 - t] as (typeof strengths)[0];
      const home = t === 0 ? 1 : -1;
      // Diferença relativa: o ataque de um contra a defesa do outro, descontado o
      // duelo inverso. Assim o total de gols não depende da escala absoluta.
      const edge = mine.attack - theirs.defence - (theirs.attack - mine.defence);
      const xgMatch = params.baseXg * Math.exp((params.strengthSlope * edge) / 2 + (home * params.homeAdvantage) / 2);
      const shotRate = xgMatch / BLOCKS / params.xgPerShot;
      const shots = rng.poisson(shotRate);
      for (let s = 0; s < shots; s++) {
        const penalty = rng.chance(PENALTY_SHARE);
        // Chutes de bola rolando com média ajustada para que, contando os
        // pênaltis, o xG médio por finalização seja o do arquivo de regras.
        const openPlayMean = (params.xgPerShot - PENALTY_SHARE * PENALTY_XG) / (1 - PENALTY_SHARE);
        const shotXg = penalty ? PENALTY_XG : Math.min(0.85, openPlayMean * -Math.log(1 - rng.next() * 0.9999) * 1.02);
        team.shots++;
        team.xg += shotXg;
        const minute = minuteOf();
        const field = active(team);
        const shooter = penalty
          ? field.reduce<OnPitch | null>((best, p) => (!best || p.player.attributes.composure + p.player.attributes.finishing > best.player.attributes.composure + best.player.attributes.finishing ? p : best), null)
          : weightedPick(rng, field, (p) => SCORER_SLOT[p.slot] * (p.player.attributes.finishing + 4));
        if (!shooter) continue;
        // O goleiro e a finalização deslocam um pouco a chance do chute.
        const keeper = active(opp).find((p) => p.slot === 'GK');
        const keeperEdge = keeper ? (keeper.player.attributes.reflexes - 12) * 0.012 : -0.1;
        const shotEdge = (shooter.player.attributes.finishing - 12) * 0.01;
        const pGoal = clamp(shotXg * (1 + shotEdge - keeperEdge), 0.01, 0.95);
        if (rng.chance(pGoal)) {
          team.goals++;
          team.onTarget++;
          shooter.goals++;
          let assistId: string | null = null;
          if (!penalty && rng.chance(0.74)) {
            const assister = weightedPick(rng, field.filter((p) => p !== shooter), (p) => ASSIST_SLOT[p.slot] * (p.player.attributes.passing + p.player.attributes.vision));
            if (assister) {
              assister.assists++;
              assistId = assister.player.id;
            }
          }
          report.goals.push({ minute, side: team.side, scorerId: shooter.player.id, assistId, penalty });
        } else if (rng.chance(0.34)) {
          team.onTarget++;
        }
      }

      // Cartões.
      for (let y = rng.poisson(yellowsPerBlock); y > 0; y--) {
        const offender = weightedPick(rng, active(team), (p) => FOUL_SLOT[p.slot] * (8 + p.player.personality.temperament * 0.4) * (p.yellows > 0 ? 0.25 : 1));
        if (!offender) break;
        offender.yellows++;
        const minute = minuteOf();
        const second = offender.yellows >= 2;
        report.cards.push({ minute, side: team.side, playerId: offender.player.id, red: second });
        if (second) {
          offender.sentOff = true;
          offender.endMinute = minute;
        }
      }
      if (rng.chance(redPerBlock)) {
        const offender = weightedPick(rng, active(team), (p) => FOUL_SLOT[p.slot] * (6 + p.player.personality.temperament * 0.6));
        if (offender) {
          const minute = minuteOf();
          offender.sentOff = true;
          offender.endMinute = minute;
          report.cards.push({ minute, side: team.side, playerId: offender.player.id, red: true });
        }
      }

      // Lesões: o técnico troca quem se machucou, se ainda puder.
      for (const p of active(team)) {
        const tiredness = 1 + Math.max(0, 60 - p.condition) / 30;
        if (!rng.chance(injuryPerBlock * tiredness)) continue;
        const kind = rng.weighted((Object.entries(INJURY_DAYS) as [keyof typeof INJURY_DAYS, readonly [number, number, number]][]).map(([k, v]) => [k, v[2]] as const));
        const [lo, hi] = INJURY_DAYS[kind];
        const minute = minuteOf();
        report.injuries.push({ minute, side: team.side, playerId: p.player.id, days: rng.int(lo, hi) });
        if (!substitute(team, p, minute)) p.endMinute = minute;
      }

      // Desgaste.
      for (const p of active(team)) p.condition = Math.max(5, p.condition - fatiguePerBlock(p) * rng.range(0.85, 1.15));
    }
  }

  const [home, away] = teams;
  const fullTime = BLOCKS * BLOCK_MINUTES;
  const rate = (team: TeamState, opp: TeamState, p: OnPitch) => {
    const minutes = (p.endMinute ?? fullTime) - p.startMinute;
    const result = team.goals > opp.goals ? 0.3 : team.goals < opp.goals ? -0.3 : 0;
    const sector = sectorOf(p.slot);
    let r = 6.2 + result + p.goals * 1.0 + p.assists * 0.6 - p.yellows * 0.25 - (p.sentOff ? 1.4 : 0);
    if (sector === 'GK' || sector === 'DF') r += opp.goals === 0 ? 0.45 : -0.22 * opp.goals;
    r += (positionalRating(p.player, p.slot) - 12) * 0.06 + rng.normal(0, 0.35);
    if (minutes < 20) r = 6 + (r - 6) * 0.5;
    return { playerId: p.player.id, slot: p.slot, minutes: Math.max(1, minutes), rating: Math.round(clamp(r, 3, 10) * 10) };
  };
  const homeLine = home.everyone.map((p) => rate(home, away, p));
  const awayLine = away.everyone.map((p) => rate(away, home, p));
  const motm = [...homeLine.map((l) => ({ l, won: home.goals >= away.goals })), ...awayLine.map((l) => ({ l, won: away.goals >= home.goals }))].sort(
    (a, b) => b.l.rating + (b.won ? 3 : 0) - (a.l.rating + (a.won ? 3 : 0)),
  )[0];

  const homeClub = input.home.club;
  // O sorteio acontece sempre, para a sequência do RNG não depender das finanças.
  const noise = rng.normal(0, 0.06);
  const crowd = input.crowd;
  const fill = crowd
    ? clamp(crowd.demand + noise, 0.05, 1)
    : clamp(0.32 + homeClub.reputation / 220 + (input.away.club.reputation - 60) / 400 + noise, 0.15, 1);
  const attendance = Math.round(homeClub.stadium.capacity * fill);
  const ticket = crowd ? crowd.ticketCents : params.ticketPriceCents * (0.6 + homeClub.reputation / 125);
  const gate: Cents = cents(Math.round((attendance * ticket) / 100) * 100);
  const homePossession = Math.round(possessionSum / BLOCKS);

  const conditionAfter: Record<string, number> = {};
  for (const team of teams) for (const p of team.everyone) conditionAfter[p.player.id] = Math.round(p.condition);

  report.goals.sort((a, b) => a.minute - b.minute);
  report.cards.sort((a, b) => a.minute - b.minute);

  return {
    report: {
      fixtureId: input.fixtureId,
      ...report,
      stats: {
        possession: [homePossession, 100 - homePossession],
        shots: [home.shots, away.shots],
        onTarget: [home.onTarget, away.onTarget],
        xg: [Math.round(home.xg * 100), Math.round(away.xg * 100)],
      },
      lineups: { home: homeLine, away: awayLine },
      formations: [home.formation, away.formation],
      motmId: motm?.l.playerId ?? homeLine[0]?.playerId ?? '',
      attendance,
      gate,
    },
    effects: { conditionAfter },
  };
}

export function scoreOf(report: MatchReport): [number, number] {
  let h = 0;
  let a = 0;
  for (const g of report.goals) {
    if (g.side === 'home') h++;
    else a++;
  }
  return [h, a];
}
