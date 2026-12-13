import type {
  AcademyView,
  BoardView,
  ClubRef,
  FacilitiesView,
  FacilityRow,
  FansView,
  FixtureView,
  JournalistView,
  NewsView,
  WorkQuoteView,
  WorkView,
} from '../commands/types';
import { MAX_SQUAD } from '../market/contracts';
import { ageOn } from '../people/ability';
import { band } from '../people/relations';
import { FACILITY_KINDS, FAN_GROUPS, type Facilities, type FacilityKind, type Fixture, type Journalist, type Player, type Work, type WorkKind, type WorldState } from '../state/world';
import { PRO_AGE } from './academy';
import { analysisFactor, comfortFactor, developmentFactor, injuryFactor, MAX_WORKS, youthQuality } from './facilities';
import { PROTEST_MOOD } from './politics';
import type { LifeService } from './service';

export interface LifeViewContext {
  readonly world: WorldState;
  readonly life: LifeService;
  clubRef(id: string): ClubRef;
  fixtureView(f: Fixture): FixtureView;
  playerName(p: Player): string;
  starsFor(ability: number): number;
  squadSize(clubId: string): number;
  standingPosition(clubId: string): number | null;
}

/** Efeito de cada estrutura em % sobre o normal. */
function effectPct(kind: FacilityKind, f: Facilities): number {
  switch (kind) {
    case 'training':
      return Math.round((developmentFactor(f) - 1) * 100);
    case 'medical':
      return Math.round((1 - injuryFactor(f)) * 100);
    case 'youth':
      return youthQuality(f);
    case 'analysis':
      return Math.round((analysisFactor(f) - 1) * 100);
    case 'stadium':
      return Math.round((comfortFactor(f) - 1) * 100);
  }
}

/** Visões da Fase 6 para a interface: rumores não dizem se são verdade. */
export class LifeViews {
  constructor(private readonly ctx: LifeViewContext) {}

  private get world(): WorldState {
    return this.ctx.world;
  }
  private get careerId(): string | null {
    return this.world.career.clubId;
  }

  private journalistView(j: Journalist | undefined): JournalistView | null {
    return j ? { ...j, name: `${j.firstName} ${j.lastName}` } : null;
  }

  news(limit = 60): NewsView | null {
    if (!this.careerId) return null;
    const press = this.world.life.press;
    const byId = new Map(press.journalists.map((j) => [j.id, j]));
    const items = [...press.news]
      .reverse()
      .slice(0, limit)
      .map((n) => ({
        id: n.id,
        date: n.date,
        kind: n.kind,
        key: n.key,
        params: n.params,
        journalist: this.journalistView(n.journalistId ? byId.get(n.journalistId) : undefined),
        playerId: n.playerId,
      }));
    return {
      items,
      feed: [...press.feed].reverse().slice(0, limit),
      publicRep: press.publicRep,
      publicBand: band(press.publicRep),
      journalists: press.journalists.map((j) => this.journalistView(j) as JournalistView),
      announceable: this.ctx.life.announceable().map((p) => ({
        playerId: p.id,
        name: this.ctx.playerName(p),
        position: p.positions[0] ?? 'CM',
        stars: this.ctx.starsFor(p.ability),
        arrived: this.world.market.transfers.filter((t) => t.playerId === p.id).at(-1)?.date ?? this.world.date,
      })),
    };
  }

  academy(): AcademyView | null {
    const clubId = this.careerId;
    if (!clubId) return null;
    const a = this.world.life.academy;
    const today = this.world.date;
    const youths = [...a.youths]
      .sort((x, y) => y.potential - x.potential || (x.id < y.id ? -1 : 1))
      .map((y) => {
        const age = ageOn(y.birthDate, today);
        return {
          id: y.id,
          name: `${y.firstName} ${y.lastName}`,
          age,
          nationality: y.nationality,
          position: y.position,
          stars: this.ctx.starsFor(y.ability),
          potentialStars: this.ctx.starsFor(y.potential),
          professionalism: y.professionalism,
          intake: y.intake,
          highlight: y.highlight,
          watchedBy: y.watchedBy ? this.ctx.clubRef(y.watchedBy) : null,
          canPromote: age >= PRO_AGE,
        };
      });
    return {
      youths,
      level: this.world.life.facilities[clubId]?.youth ?? 3,
      nextIntake: this.ctx.life.nextIntake(),
      showcase: { date: this.ctx.life.nextShowcase(), last: a.showcase },
      promoted: [...a.promoted].reverse().map((x) => {
        const p = this.world.players[x.playerId];
        return { playerId: x.playerId, name: p ? this.ctx.playerName(p) : x.playerId, date: x.date, apps: p?.stats.apps ?? 0 };
      }),
      lost: [...a.lost].reverse().map((x) => ({ name: x.name, club: this.ctx.clubRef(x.clubId), date: x.date })),
      squadSize: this.ctx.squadSize(clubId),
      maxSquad: MAX_SQUAD,
      proAge: PRO_AGE,
    };
  }

  private workView(w: Work): WorkView {
    const total = Math.max(1, w.endsOn - w.startedOn);
    return {
      id: w.id,
      kind: w.kind,
      startedOn: w.startedOn,
      endsOn: w.endsOn,
      totalCost: w.totalCost,
      monthlyCost: w.monthlyCost,
      paidMonths: w.paidMonths,
      months: w.months,
      seats: w.seats,
      progress: Math.max(0, Math.min(1, (this.world.date - w.startedOn) / total)),
    };
  }

  private quoteView(kind: WorkKind): WorkQuoteView | null {
    const q = this.ctx.life.quote(kind);
    return q ? { kind, toLevel: q.toLevel, totalCost: q.totalCost, months: q.months, seats: q.seats, needsApproval: q.needsApproval, blocked: q.blocked } : null;
  }

  facilities(): FacilitiesView | null {
    const clubId = this.careerId;
    const club = clubId ? this.world.clubs[clubId] : undefined;
    const f = clubId ? this.world.life.facilities[clubId] : undefined;
    if (!club || !f) return null;
    const works = this.world.life.works.filter((w) => w.clubId === club.id);
    const rows: FacilityRow[] = FACILITY_KINDS.map((kind) => {
      const w = works.find((x) => x.kind === kind);
      return { kind, level: f[kind], effectPct: effectPct(kind, f), work: w ? this.workView(w) : null, quote: this.quoteView(kind) };
    });
    const exp = works.find((x) => x.kind === 'expansion');
    const att = this.world.finance.clubs[club.id]?.attendance;
    return {
      rows,
      stadium: { name: club.stadium.name, capacity: club.stadium.capacity, averageAttendance: att && att.matches > 0 ? Math.round(att.total / att.matches) : null },
      expansion: { work: exp ? this.workView(exp) : null, quote: this.quoteView('expansion') },
      works: works.map((w) => this.workView(w)),
      maxWorks: MAX_WORKS,
      balance: club.finances.balance,
    };
  }

  board(): BoardView | null {
    const clubId = this.careerId;
    const club = clubId ? this.world.clubs[clubId] : undefined;
    const politics = this.world.life.politics;
    if (!club || !politics) return null;
    const goal = this.world.career.goal;
    const p = politics.president;
    return {
      president: { name: `${p.firstName} ${p.lastName}`, profile: p.profile, since: p.since },
      model: club.model,
      situationPct: politics.situationPct,
      autonomyCut: politics.autonomyCut,
      required: goal ? { expectation: goal.expectation, position: goal.position, current: this.ctx.standingPosition(club.id) } : null,
      desired: politics.goals.map((g) => ({
        kind: g.kind,
        target: g.target,
        progress: this.ctx.life.goalProgress(g),
        status: g.status,
        subject: (g.subjectId as FacilityKind | null) ?? null,
      })),
      election: politics.nextElection
        ? {
            date: politics.nextElection,
            campaign: politics.campaign
              ? {
                  candidates: politics.campaign.candidates.map((c) => ({ id: c.id, name: `${c.firstName} ${c.lastName}`, profile: c.profile, incumbent: c.incumbent })),
                  supported: politics.campaign.supported,
                }
              : null,
          }
        : null,
      approvals: [...politics.approvals].reverse().slice(0, 10).map((a) => ({ date: a.date, kind: a.kind, amount: a.amount, approved: a.approved })),
      thresholds: this.ctx.life.thresholds(),
    };
  }

  fans(): FansView | null {
    const clubId = this.careerId;
    const club = clubId ? this.world.clubs[clubId] : undefined;
    const fans = this.world.life.fans;
    if (!club || !fans) return null;
    const mood = this.world.career.relations.fans;
    const fin = this.world.finance.clubs[club.id];
    const played = this.world.fixtures.filter((f) => f.score && (f.homeId === club.id || f.awayId === club.id));
    return {
      groups: FAN_GROUPS.map((group) => ({ group, pct: fans.groups[group] })),
      mood,
      band: band(mood),
      expectations: fans.expectations.map((e) => {
        let subject: string | null = null;
        if (e.kind === 'beatRival' && e.subjectId) subject = this.world.clubs[e.subjectId]?.popularName ?? null;
        if (e.kind === 'keepIdol' && e.subjectId) {
          const p = this.world.players[e.subjectId];
          subject = p ? this.ctx.playerName(p) : null;
        }
        return { kind: e.kind, status: e.status, subject };
      }),
      rivals: club.rivals.map((id) => {
        const last = played.filter((f) => f.homeId === id || f.awayId === id).at(-1);
        return { club: this.ctx.clubRef(id), last: last ? this.ctx.fixtureView(last) : null };
      }),
      members: fin?.members ?? 0,
      fanBaseThousands: club.fanBaseThousands,
      averageAttendance: fin && fin.attendance.matches > 0 ? Math.round(fin.attendance.total / fin.attendance.matches) : null,
      capacity: club.stadium.capacity,
      lastProtest: fans.lastProtest,
      protestRisk: mood < PROTEST_MOOD,
    };
  }
}
