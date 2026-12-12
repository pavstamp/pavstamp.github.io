import { Rng } from '../core/rng';
import { assignAgents, generateAgents } from '../people/agents';
import { coachTraits, FREE_COACH_COUNT, generateFreeCoach } from '../people/coaches';
import { generateClubStaff, generateFreeStaff } from '../people/staff';
import { DIRECTOR_ATTRIBUTES, type Coach, type PeopleState, type Player, type WorldState } from '../state/world';

/** Atributo neutro do diretor até a criação de personagem (Fase 7). */
export const DEFAULT_DIRECTOR_ATTRIBUTE = 10;

export function emptyPeople(): PeopleState {
  return {
    seq: 0,
    messages: [],
    meetings: [],
    requests: [],
    relationLog: [],
    weekly: [],
    agentRelations: {},
    promises: [],
    ultimatum: null,
    interview: null,
    cooldowns: {},
    reviewedSeason: null,
  };
}

/**
 * Prepara técnicos, funcionários e agentes de um mundo. Usado ao criar o
 * mundo e na migração v3 → v4. Cada parte usa um fluxo aleatório próprio,
 * derivado da semente: o resto do mundo não muda.
 */
export function initPeople(world: WorldState): void {
  const w = world as WorldState & Partial<Pick<WorldState, 'staff' | 'agents' | 'people'>>;
  const career = w.career as WorldState['career'] & Partial<Pick<WorldState['career'], 'director' | 'goal' | 'hiredOn'>>;
  career.director ??= Object.fromEntries(DIRECTOR_ATTRIBUTES.map((k) => [k, DEFAULT_DIRECTOR_ATTRIBUTE])) as WorldState['career']['director'];
  career.goal ??= null;
  career.hiredOn ??= null;

  // Traços novos dos técnicos.
  const traitRng = Rng.fromSeed(`${world.seed}:coach-traits`);
  for (const c of Object.values(world.coaches).sort((a, b) => (a.id < b.id ? -1 : 1)) as (Coach & Partial<Coach>)[]) {
    const traits = coachTraits(traitRng);
    c.style ??= traits.style;
    c.rigidity ??= traits.rigidity;
    c.interim ??= false;
  }
  const coachRng = Rng.fromSeed(`${world.seed}:free-coaches`);
  for (let i = 1; i <= FREE_COACH_COUNT; i++) {
    const id = `cf${i}`;
    if (!world.coaches[id]) world.coaches[id] = generateFreeCoach(coachRng, id, world.date);
  }

  if (!w.staff) {
    const staff: WorldState['staff'] = {};
    let seq = 0;
    const nextId = () => `s${++seq}`;
    const staffRng = Rng.fromSeed(`${world.seed}:staff`);
    for (const club of Object.values(world.clubs).sort((a, b) => (a.id < b.id ? -1 : 1))) {
      for (const s of generateClubStaff({ rng: staffRng.fork(club.id), today: world.date, clubId: club.id, clubReputation: club.reputation, nextId })) {
        staff[s.id] = s;
      }
    }
    for (const s of generateFreeStaff(staffRng, world.date, nextId)) staff[s.id] = s;
    w.staff = staff;
  }

  if (!w.agents) {
    const agentRng = Rng.fromSeed(`${world.seed}:agents`);
    const agents = generateAgents(agentRng);
    w.agents = Object.fromEntries(agents.map((a) => [a.id, a]));
    assignAgents(agentRng, Object.values(world.players) as Player[], agents);
  }
  for (const p of Object.values(world.players) as (Player & Partial<Player>)[]) p.agentId ??= null;

  w.people ??= emptyPeople();
}
