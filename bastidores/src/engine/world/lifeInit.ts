import { Rng } from '../core/rng';
import { initialFacilities } from '../life/facilities';
import { initialPublicRep } from '../life/press';
import type { LifeState, WorldState } from '../state/world';

/**
 * Estado do clube vivo (Fase 6): estrutura de todos os clubes, gerada da
 * semente num fluxo próprio. Política, torcida, base e jornalistas são do
 * clube do diretor e nascem quando ele assume um emprego.
 */
export function initLife(world: WorldState): void {
  const w = world as WorldState & { life?: LifeState };
  if (w.life) return;
  const rng = Rng.fromSeed(`${world.seed}:facilities`);
  const facilities: LifeState['facilities'] = {};
  for (const club of Object.values(world.clubs).sort((a, b) => (a.id < b.id ? -1 : 1))) facilities[club.id] = initialFacilities(rng, club);
  w.life = {
    seq: 0,
    facilities,
    works: [],
    academy: { youths: [], intakeSeason: null, showcase: null, promoted: [], lost: [] },
    politics: null,
    fans: null,
    press: {
      journalists: [],
      news: [],
      feed: [],
      publicRep: initialPublicRep(world.career.director.communication),
      leaked: [],
      announced: [],
    },
    cooldowns: {},
  };
}
