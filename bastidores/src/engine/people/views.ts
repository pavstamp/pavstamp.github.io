import type { GameDate } from '../core/gameDate';
import { cents, ZERO } from '../core/money';
import type {
  AgentView,
  ClubRef,
  CoachCard,
  CoachOverview,
  MeetingView,
  MessageView,
  Range,
  RelationView,
  RequestView,
  StaffOverview,
  StaffSlot,
  StaffView,
} from '../commands/types';
import { releaseCost } from '../market/contracts';
import { ageOn } from './ability';
import { commissionPct } from './agents';
import { coachBuyout, coachDemand, coachReleaseCost } from './coaches';
import { MEETING_OPTIONS, MEETING_SPEAKER } from './meetings';
import { band } from './relations';
import { isOpen } from './requests';
import { areaOf, levelFactor, STAFF_AREAS, staffWage, staffWouldJoin, type StaffArea } from './staff';
import { ULTIMATUM_MATCHES, ULTIMATUM_POINTS, type PeopleService } from './service';
import { RELATION_KEYS, STAFF_ROLES, type Coach, type CoachRequest, type Fixture, type Player, type RelationKey, type Staff, type StaffRole, type WorldState } from '../state/world';

export interface PeopleViewContext {
  readonly world: WorldState;
  readonly people: PeopleService;
  clubRef(id: string): ClubRef;
  playerName(p: Player): string;
  starsRange(p: Player): Range;
  nextFixture(clubId: string): Fixture | null;
  wageBill(clubId: string): number;
}

const round1 = (v: number) => Math.round(v * 10) / 10;

/** Visões de pessoas para a interface: nada de limites secretos. */
export class PeopleViews {
  constructor(private readonly ctx: PeopleViewContext) {}

  private get world() {
    return this.ctx.world;
  }
  private get today(): GameDate {
    return this.ctx.world.date;
  }

  inbox(): MessageView[] {
    const p = this.world.people;
    return [...p.messages].reverse().map((m) => {
      let open = false;
      if (m.link?.kind === 'meeting') open = p.meetings.some((x) => x.id === m.link?.id && x.status === 'open');
      if (m.link?.kind === 'request') open = p.requests.some((x) => x.id === m.link?.id && x.status === 'open');
      if (m.link?.kind === 'offer') open = this.world.market.offers.some((x) => x.id === m.link?.id && x.status === 'pending');
      return { ...m, open };
    });
  }

  relations(): RelationView[] {
    if (!this.world.career.clubId) return [];
    return RELATION_KEYS.map((k) => this.relation(k));
  }

  relation(key: RelationKey): RelationView {
    const career = this.world.career;
    const p = this.world.people;
    const value = career.relations[key];
    const first = p.weekly[0];
    const history = [...p.weekly.map((w) => w.values[key] ?? value), value].slice(-9);
    const last = [...p.relationLog].reverse().find((l) => l.key === key);
    return {
      key,
      value,
      band: band(value),
      delta: first ? value - (first.values[key] ?? value) : 0,
      since: first?.date ?? null,
      history,
      want: this.want(key),
      why: last ? { reason: last.reason, params: last.params, delta: last.delta, date: last.date } : null,
    };
  }

  private want(key: RelationKey): RelationView['want'] {
    const clubId = this.world.career.clubId;
    if (!clubId) return null;
    const p = this.world.people;
    switch (key) {
      case 'president': {
        const goal = this.world.career.goal;
        if (!goal || p.reviewedSeason === this.world.season) return null;
        return { key: 'goal', params: { position: goal.position, goal: { key: `expectation.${goal.expectation}` } } };
      }
      case 'coach': {
        const coach = this.coachOf(clubId);
        if (!coach || coach.interim) return { key: 'interim', params: {} };
        const r = p.requests.find((x) => isOpen(x) && x.coachId === coach.id);
        return r ? { key: `request.${r.kind}`, params: this.ctx.people.requestParams(r) } : { key: 'none', params: {} };
      }
      case 'dressingRoom': {
        const m = p.meetings.find((x) => x.status === 'open' && x.topic === 'playerMinutes');
        const player = m?.subjectId ? this.world.players[m.subjectId] : undefined;
        return player ? { key: 'minutes', params: { player: this.ctx.playerName(player) } } : { key: 'harmony', params: {} };
      }
      case 'fans': {
        const club = this.world.clubs[clubId];
        const next = this.ctx.nextFixture(clubId);
        const oppId = next ? (next.homeId === clubId ? next.awayId : next.homeId) : null;
        if (club && oppId && club.rivals.includes(oppId)) return { key: 'beatRival', params: { club: this.world.clubs[oppId]?.popularName ?? '' } };
        return { key: 'wins', params: {} };
      }
      case 'board': {
        const club = this.world.clubs[clubId];
        if (club && this.ctx.wageBill(clubId) > club.finances.wageBudgetWeekly) return { key: 'cutWages', params: {} };
        return { key: 'budget', params: {} };
      }
    }
  }

  private coachOf(clubId: string): Coach | null {
    const id = this.world.clubs[clubId]?.coachId;
    return id ? (this.world.coaches[id] ?? null) : null;
  }

  coachCard(c: Coach): CoachCard {
    return {
      id: c.id,
      name: `${c.firstName} ${c.lastName}`,
      age: ageOn(c.birthDate, this.today),
      nationality: c.nationality,
      club: c.clubId ? this.ctx.clubRef(c.clubId) : null,
      reputation: c.reputation,
      quality: c.quality,
      youthFocus: c.youthFocus,
      temperament: c.temperament,
      rigidity: c.rigidity,
      style: c.style,
      formation: c.formation,
      contract: c.contract ? { wageWeekly: c.contract.wageWeekly, endDate: c.contract.endDate } : null,
      interim: c.interim,
      demand: coachDemand(c),
      buyout: coachBuyout(c),
    };
  }

  meeting(id: string): MeetingView | null {
    const m = this.world.people.meetings.find((x) => x.id === id);
    if (!m) return null;
    const speaker = MEETING_SPEAKER[m.topic];
    let speakerName: string | null = null;
    if (speaker === 'coach') {
      const c = m.subjectId ? this.world.coaches[m.subjectId] : undefined;
      speakerName = c ? `${c.firstName} ${c.lastName}` : null;
    } else if (speaker === 'player') {
      const p = m.subjectId ? this.world.players[m.subjectId] : undefined;
      speakerName = p ? this.ctx.playerName(p) : null;
    } else if (speaker === 'agent') {
      const a = m.subjectId ? this.world.agents[m.subjectId] : undefined;
      speakerName = a ? `${a.firstName} ${a.lastName}` : null;
    }
    const player = m.playerId ? this.world.players[m.playerId] : undefined;
    const interview = this.world.people.interview;
    const coach = m.topic === 'interview' && m.subjectId ? this.world.coaches[m.subjectId] : undefined;
    return {
      id: m.id,
      topic: m.topic,
      speaker,
      speakerName,
      playerName: player ? this.ctx.playerName(player) : null,
      step: m.step,
      steps: MEETING_OPTIONS[m.topic].length,
      options: m.status === 'open' ? this.ctx.people.optionsFor(m) : [],
      status: m.status,
      answers: m.answers,
      effects: m.effects,
      outcome: m.outcome,
      expiresOn: m.expiresOn,
      interview:
        coach && interview && interview.meetingId === m.id
          ? { coach: this.coachCard(coach), accepted: interview.accepted, demand: interview.demand }
          : coach
            ? { coach: this.coachCard(coach), accepted: null, demand: coachDemand(coach) }
            : null,
    };
  }

  private requestView(r: CoachRequest): RequestView {
    return {
      id: r.id,
      kind: r.kind,
      status: r.status,
      createdOn: r.createdOn,
      deadline: r.deadline,
      params: this.ctx.people.requestParams(r),
      playerId: r.playerId,
    };
  }

  staffView(s: Staff): StaffView {
    const club = this.world.career.clubId ? this.world.clubs[this.world.career.clubId] : undefined;
    return {
      id: s.id,
      name: `${s.firstName} ${s.lastName}`,
      age: ageOn(s.birthDate, this.today),
      nationality: s.nationality,
      role: s.role,
      level: s.level,
      reputation: s.reputation,
      wageWeekly: s.contract?.wageWeekly ?? null,
      contractEnd: s.contract?.endDate ?? null,
      demand: staffWage(s.level, s.reputation),
      wouldJoin: club ? staffWouldJoin(s, club.reputation) : false,
      releaseCost: s.contract ? releaseCost(s.contract, this.today) : ZERO,
    };
  }

  /** Efeito do cargo na unidade que a interface mostra. */
  private impact(role: StaffRole, level: number | null): number {
    const f = levelFactor(level);
    switch (role) {
      case 'assistant':
        return round1(1.2 * f);
      case 'goalkeeperCoach':
        return round1(0.6 * f);
      case 'fitnessCoach':
        return round1(1.5 * f);
      case 'doctor':
        return Math.round(-15 * f);
      case 'physio':
        return Math.round(-10 * f);
      case 'psychologist':
        return Math.round(2 * f);
      case 'analyst':
        return Math.round(50 * f);
      case 'headScout':
        return Math.max(4, Math.min(9, Math.round(7 * (1 - 0.3 * f))));
    }
  }

  private slot(clubId: string, role: StaffRole): StaffSlot {
    const holder = this.ctx.people.staffIn(clubId, role);
    return { role, area: areaOf(role), holder: holder ? this.staffView(holder) : null, impact: this.impact(role, holder?.level ?? null) };
  }

  staff(): StaffOverview | null {
    const clubId = this.world.career.clubId;
    if (!clubId) return null;
    return {
      areas: (Object.keys(STAFF_AREAS) as StaffArea[]).map((area) => ({ area, slots: STAFF_AREAS[area].map((role) => this.slot(clubId, role)) })),
      wageBillWeekly: this.ctx.people.staffWageBill(clubId),
    };
  }

  staffCandidates(role: StaffRole): StaffView[] {
    if (!STAFF_ROLES.includes(role)) return [];
    return Object.values(this.world.staff)
      .filter((s) => !s.clubId && s.role === role)
      .sort((a, b) => b.level - a.level || (a.id < b.id ? -1 : 1))
      .map((s) => this.staffView(s));
  }

  coachOverview(): CoachOverview | null {
    const clubId = this.world.career.clubId;
    if (!clubId) return null;
    const p = this.world.people;
    const coach = this.coachOf(clubId);
    const interview = p.interview;
    const candidate = interview ? this.world.coaches[interview.coachId] : undefined;
    const nextMeeting = p.cooldowns['coachMeeting'];
    const openMeeting = p.meetings.find((m) => m.status === 'open' && (m.topic === 'coachCheckIn' || m.topic === 'coachPressure'));
    return {
      coach: coach ? this.coachCard(coach) : null,
      trust: coach && !coach.interim ? this.relation('coach') : null,
      requests: [...p.requests]
        .filter((r) => coach && r.coachId === coach.id)
        .sort((a, b) => Number(!isOpen(a)) - Number(!isOpen(b)) || b.createdOn - a.createdOn)
        .slice(0, 12)
        .map((r) => this.requestView(r)),
      technical: STAFF_AREAS.technical.map((role) => this.slot(clubId, role)),
      canMeet: !!coach && !coach.interim && !openMeeting && (nextMeeting === undefined || nextMeeting <= this.today),
      nextMeetingOn: nextMeeting !== undefined && nextMeeting > this.today ? nextMeeting : null,
      openMeetingId: openMeeting?.id ?? null,
      releaseCost: coach && !coach.interim ? coachReleaseCost(coach, this.today) : cents(0),
      hasAssistant: !!this.ctx.people.staffIn(clubId, 'assistant'),
      interview:
        interview && candidate
          ? {
              coach: this.coachCard(candidate),
              meetingId: interview.meetingId,
              meetingOpen: p.meetings.some((m) => m.id === interview.meetingId && m.status === 'open'),
              accepted: interview.accepted,
              demand: interview.demand,
              until: interview.until,
            }
          : null,
      ultimatum: p.ultimatum ? { matches: p.ultimatum.matches, points: p.ultimatum.points, ofMatches: ULTIMATUM_MATCHES, needed: ULTIMATUM_POINTS } : null,
    };
  }

  coachCandidates(): CoachCard[] {
    const clubId = this.world.career.clubId;
    return Object.values(this.world.coaches)
      .filter((c) => !c.interim && c.clubId !== clubId)
      .sort((a, b) => Number(a.clubId !== null) - Number(b.clubId !== null) || b.reputation - a.reputation)
      .slice(0, 60)
      .map((c) => this.coachCard(c));
  }

  agent(id: string): AgentView | null {
    const a = this.world.agents[id];
    if (!a) return null;
    const relation = this.ctx.people.agentRelation(id);
    const clients = Object.values(this.world.players)
      .filter((p) => p.agentId === id && !p.retired)
      .sort((x, y) => y.ability - x.ability);
    return {
      id,
      name: `${a.firstName} ${a.lastName}`,
      nationality: a.nationality,
      size: a.size,
      reputation: a.reputation,
      relation,
      band: band(relation),
      commissionPct: commissionPct(a, relation),
      clients: clients.slice(0, 40).map((p) => ({
        id: p.id,
        name: this.ctx.playerName(p),
        positions: p.positions,
        age: ageOn(p.birthDate, this.today),
        club: p.clubId ? this.ctx.clubRef(p.clubId) : null,
        stars: this.ctx.starsRange(p),
      })),
      clientCount: clients.length,
    };
  }

  /** Agente do jogador, para o perfil e a negociação. */
  agentOf(p: Player): { id: string; name: string; commissionPct: number } | null {
    const a = p.agentId ? this.world.agents[p.agentId] : undefined;
    if (!a) return null;
    return { id: a.id, name: `${a.firstName} ${a.lastName}`, commissionPct: commissionPct(a, this.ctx.people.agentRelation(a.id)) };
  }
}
