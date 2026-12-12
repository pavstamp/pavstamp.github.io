import { scale, type Cents, ZERO, add } from '../core/money';
import type { Rng } from '../core/rng';
import { NAME_POOLS } from '../data/names';
import type { Agent, Player } from '../state/world';

/**
 * Agentes e empresários (GDD 5.5). A relação de 0 a 100 com cada agente
 * muda o interesse dos clientes dele e a comissão cobrada.
 */
export const AGENT_COUNT = 40;
export const NEUTRAL_AGENT = 50;
/** Parte dos jogadores sem agente nenhum. */
export const NO_AGENT_SHARE = 0.12;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export function generateAgents(rng: Rng, count: number = AGENT_COUNT): Agent[] {
  const out: Agent[] = [];
  for (let i = 0; i < count; i++) {
    const nationality = rng.chance(0.85) ? 'BRA' : rng.pick(['ARG', 'URU', 'POR'] as const);
    const pool = NAME_POOLS[nationality === 'POR' ? 'BRA' : nationality] ?? NAME_POOLS['BRA']!;
    // Poucos grandes, muitos pequenos.
    const size = i < 5 ? 'large' : i < 15 ? 'medium' : 'small';
    out.push({
      id: `a${i + 1}`,
      firstName: rng.pick(pool.first),
      lastName: rng.pick(pool.last),
      nationality,
      size,
      greed: rng.int(4, 18),
      reputation: clamp(Math.round((size === 'large' ? 75 : size === 'medium' ? 55 : 35) + rng.normal(0, 8)), 10, 95),
    });
  }
  return out;
}

/**
 * Distribui os jogadores entre os agentes: os grandes ficam com os
 * melhores. Determinístico dado o RNG (usado na criação e na migração).
 */
export function assignAgents(rng: Rng, players: readonly Player[], agents: readonly Agent[]): void {
  const weightFor = (a: Agent, ability: number) => {
    const sizeWeight = a.size === 'large' ? 6 : a.size === 'medium' ? 3 : 1;
    const fit = a.size === 'large' ? ability / 100 : a.size === 'medium' ? 1 : 1.6 - ability / 200;
    return Math.max(0.05, sizeWeight * fit);
  };
  const sorted = [...players].sort((a, b) => (a.id < b.id ? -1 : 1));
  for (const p of sorted) {
    if (rng.chance(NO_AGENT_SHARE)) {
      p.agentId = null;
      continue;
    }
    p.agentId = rng.weighted(agents.map((a) => [a.id, weightFor(a, p.ability)] as const));
  }
}

/** Comissão do agente em pontos percentuais (2 a 10): ganância menos a relação. */
export function commissionPct(agent: Pick<Agent, 'greed'>, relation: number): number {
  return clamp(Math.round(3 + agent.greed * 0.35 - (relation - NEUTRAL_AGENT) / 10), 2, 10);
}

/** Comissão paga numa contratação: percentual sobre a taxa e sobre o primeiro ano de salário. */
export function agentFee(pct: number, fee: Cents, wageWeekly: Cents | null): Cents {
  const wages = wageWeekly ? scale(wageWeekly, 52) : ZERO;
  return scale(add(fee, wages), pct / 100);
}

/** Quanto a relação com o agente muda o interesse do cliente (−10 a +10). */
export function agentInterestBonus(relation: number): number {
  return clamp(Math.round((relation - NEUTRAL_AGENT) / 5), -10, 10);
}
