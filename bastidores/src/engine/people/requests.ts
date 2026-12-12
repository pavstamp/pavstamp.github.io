import { addDays, type GameDate } from '../core/gameDate';
import type { CoachRequest, Player, Staff, TransferRecord } from '../state/world';
import { REQUEST_STAFF_LEVEL } from './staff';

/**
 * Pedidos do técnico (GDD 5.3): reforço numa posição, saída de um jogador
 * que ele não usa, um funcionário. Cada um tem prazo; cumprir aumenta a
 * confiança, deixar vencer derruba.
 */
export const MAX_OPEN_REQUESTS = 2;
export const REQUEST_CHANCE = 0.35;
/** Prazo quando não há janela à vista (livres ainda podem ser contratados). */
export const REQUEST_DAYS = 45;
export const STAFF_REQUEST_DAYS = 30;
/** Janela que abre em até tantos dias conta como prazo. */
export const WINDOW_LOOKAHEAD = 60;

export const TRUST = {
  fulfilled: 8,
  fulfilledPromised: 10,
  failed: -6,
  failedPromised: -10,
  refused: -4,
  accepted: 2,
} as const;

/** Abaixo disto o técnico reclama em público; muito abaixo, pode pedir demissão. */
export const COMPLAIN_TRUST = 20;
export const RESIGN_TRUST = 10;
export const RESIGN_CHANCE = 0.35;
export const COMPLAIN_COOLDOWN = 30;

export function isOpen(r: Pick<CoachRequest, 'status'>): boolean {
  return r.status === 'open' || r.status === 'accepted';
}

/**
 * Prazo de um reforço ou de uma venda: o fim da janela aberta, ou da
 * próxima se ela abrir logo; senão, 45 dias.
 */
export function marketDeadline(
  today: GameDate,
  win: { readonly open: boolean; readonly closesOn: GameDate | null; readonly opensOn: GameDate | null },
  nextClose: GameDate | null,
): GameDate {
  if (win.open && win.closesOn) return win.closesOn;
  if (win.opensOn && win.opensOn - today <= WINDOW_LOOKAHEAD && nextClose) return nextClose;
  return addDays(today, REQUEST_DAYS);
}

export interface FulfilmentContext {
  readonly careerClubId: string;
  readonly players: Readonly<Record<string, Player>>;
  readonly transfers: readonly TransferRecord[];
  readonly staffInRole: (role: Staff['role']) => Staff | null;
}

/** O pedido já foi atendido? */
export function isFulfilled(r: CoachRequest, ctx: FulfilmentContext): boolean {
  switch (r.kind) {
    case 'signing':
      return ctx.transfers.some((t) => {
        if (t.toClubId !== ctx.careerClubId || t.date < r.createdOn || t.kind === 'loanReturn') return false;
        const p = ctx.players[t.playerId];
        return !!p && p.clubId === ctx.careerClubId && p.positions.includes(r.position ?? 'CM') && p.ability >= (r.minAbility ?? 0);
      });
    case 'sale': {
      const p = r.playerId ? ctx.players[r.playerId] : undefined;
      return !p || p.clubId !== ctx.careerClubId;
    }
    case 'staff': {
      const s = r.staffRole ? ctx.staffInRole(r.staffRole) : null;
      return !!s && s.level >= REQUEST_STAFF_LEVEL;
    }
  }
}
