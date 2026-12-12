import { addDays, gameDate, toYmd, type GameDate } from '../core/gameDate';
import { cents, ZERO } from '../core/money';
import { Rng } from '../core/rng';
import { KIT_BRANDS, SPONSOR_BRANDS } from '../data/names';
import type { FinanceRules } from '../data/schemas';
import { amortizedPayment, referenceTicket, roundTo, sponsorValue, targetMembers } from '../finance/rules';
import type { Club, ClubFinance, FinanceState, Loan, SponsorContract, SponsorSlot, WorldState } from '../state/world';
import { loadGameData, type GameData } from './data';

/** Humor neutro da torcida usado para clubes da IA. */
export const AI_FAN_MOOD = 55;

/** Chance de cada espaço de patrocínio estar ocupado no início (master e material: sempre). */
const SLOT_FILL: Readonly<Record<SponsorSlot, number>> = { master: 1, kit: 1, back: 0.7, sleeve: 0.5, shorts: 0.4, naming: 0.35 };

export function emptyFinance(): FinanceState {
  return { seq: 0, clubs: {}, loans: [], advances: [], offers: [] };
}

export function rulesFor(data: GameData, club: Club): FinanceRules {
  const rules = data.financeRules[club.nation] ?? Object.values(data.financeRules)[0];
  if (!rules) throw new Error('no finance rules loaded');
  return rules;
}

/** Marca livre para um espaço: material esportivo tem lista própria. */
export function pickBrand(rng: Rng, slot: SponsorSlot, taken: ReadonlySet<string>): string {
  const pool = (slot === 'kit' ? KIT_BRANDS : SPONSOR_BRANDS).filter((b) => !taken.has(b));
  return rng.pick(pool.length ? pool : slot === 'kit' ? KIT_BRANDS : SPONSOR_BRANDS);
}

/** Contrato de patrocínio novo para um clube da IA ou do início do mundo. */
export function makeContract(rules: FinanceRules, rng: Rng, club: Club, slot: SponsorSlot, start: GameDate, years: number, taken: ReadonlySet<string>): SponsorContract {
  const value = sponsorValue(rules, slot, club.reputation);
  const { year } = toYmd(start);
  return {
    slot,
    brand: pickBrand(rng, slot, taken),
    annualValue: roundTo(value * rng.range(0.9, 1.1), 1_000_000),
    startDate: start,
    endDate: gameDate(year + years - 1, 12, 31),
    bonus: null,
    royaltyPct: slot === 'kit' ? rng.int(rules.sponsorship.royaltyPctMin, rules.sponsorship.royaltyPctMax) : 0,
  };
}

export function legacyLoan(rules: FinanceRules, club: Club, start: GameDate, id: string): Loan | null {
  if (club.finances.debt <= 0) return null;
  const months = rules.debt.legacyYears * 12;
  const { year, month } = toYmd(start);
  return {
    id,
    clubId: club.id,
    kind: 'legacy',
    principal: club.finances.debt,
    outstanding: club.finances.debt,
    annualRateBp: rules.debt.legacyAnnualBp,
    monthlyPayment: amortizedPayment(club.finances.debt, rules.debt.legacyAnnualBp, months),
    startDate: start,
    endDate: addDays(gameDate(year + rules.debt.legacyYears, month, 1), -1),
  };
}

/**
 * Prepara as finanças de um mundo: preços, sócios, patrocínios e a dívida
 * antiga de cada clube virando um parcelamento. Usado ao criar o mundo e na
 * migração v4 → v5, com fluxo aleatório próprio derivado da semente.
 */
export function initFinance(world: WorldState, data: GameData = loadGameData()): void {
  const w = world as WorldState & { finance?: FinanceState };
  if (w.finance) return;
  const finance = emptyFinance();
  const rng = Rng.fromSeed(`${world.seed}:finance`);
  const start = world.startDate;
  for (const club of Object.values(world.clubs)) {
    const rules = rulesFor(data, club);
    const crng = rng.fork(club.id);
    const taken = new Set<string>();
    const sponsors: SponsorContract[] = [];
    for (const slot of Object.keys(SLOT_FILL) as SponsorSlot[]) {
      if (!crng.chance(SLOT_FILL[slot])) continue;
      const began = addDays(start, -crng.int(0, 700));
      const c = makeContract(rules, crng, club, slot, began, crng.int(1, 3), taken);
      if (c.endDate < start) c.endDate = gameDate(toYmd(start).year, 12, 31);
      taken.add(c.brand);
      sponsors.push(c);
    }
    const prices = {
      ticket: referenceTicket(rules, club.reputation),
      membership: cents(rules.membership.referenceCents),
      shirt: cents(rules.merch.referenceShirtCents),
    };
    const f: ClubFinance = {
      ledger: [],
      prices,
      members: targetMembers(rules, club.fanBaseThousands, prices.membership, AI_FAN_MOOD),
      sponsors,
      arrears: ZERO,
      arrearsSince: null,
      overdue: [],
      garnishPct: 0,
      transferBan: null,
      ffp: { status: 'ok', checkedOn: null },
      attendance: { season: world.season, matches: 0, total: 0 },
      prizeSeason: null,
    };
    finance.clubs[club.id] = f;
    const loan = legacyLoan(rules, club, start, `ln${++finance.seq}`);
    if (loan) finance.loans.push(loan);
  }
  w.finance = finance;
}

/** Dívida total de um clube (empréstimos), espelhada em `club.finances.debt`. */
export function syncDebt(world: WorldState, clubId: string): void {
  const club = world.clubs[clubId];
  if (!club) return;
  let total = 0;
  for (const l of world.finance.loans) if (l.clubId === clubId) total += l.outstanding;
  club.finances.debt = cents(total);
}
