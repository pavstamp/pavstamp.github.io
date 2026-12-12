import calendarRaw from '../data/calendars/bra-serie-a.json';
import fictionalClubsRaw from '../data/fictional/clubs-bra-serie-a.json';
import nationsRaw from '../data/nations.json';
import simBraRaw from '../data/rules/sim-bra.json';
import simEurRaw from '../data/rules/sim-eur.json';
import ffpRaw from '../data/rules/ffp.json';
import comp_bra_serie_a from '../data/competitions/bra-serie-a.json';
import comp_bra_serie_b from '../data/competitions/bra-serie-b.json';
import cal_bra_serie_b from '../data/calendars/bra-serie-b.json';
import comp_bra_serie_c from '../data/competitions/bra-serie-c.json';
import cal_bra_serie_c from '../data/calendars/bra-serie-c.json';
import comp_bra_copa from '../data/competitions/bra-copa.json';
import cal_bra_copa from '../data/calendars/bra-copa.json';
import comp_eng_premier from '../data/competitions/eng-premier.json';
import cal_eng_premier from '../data/calendars/eng-premier.json';
import comp_eng_championship from '../data/competitions/eng-championship.json';
import cal_eng_championship from '../data/calendars/eng-championship.json';
import comp_eng_fa_cup from '../data/competitions/eng-fa-cup.json';
import cal_eng_fa_cup from '../data/calendars/eng-fa-cup.json';
import comp_esp_laliga from '../data/competitions/esp-laliga.json';
import cal_esp_laliga from '../data/calendars/esp-laliga.json';
import comp_esp_laliga2 from '../data/competitions/esp-laliga2.json';
import cal_esp_laliga2 from '../data/calendars/esp-laliga2.json';
import comp_esp_copa from '../data/competitions/esp-copa.json';
import cal_esp_copa from '../data/calendars/esp-copa.json';
import comp_ita_serie_a from '../data/competitions/ita-serie-a.json';
import cal_ita_serie_a from '../data/calendars/ita-serie-a.json';
import comp_ita_serie_b from '../data/competitions/ita-serie-b.json';
import cal_ita_serie_b from '../data/calendars/ita-serie-b.json';
import comp_ita_coppa from '../data/competitions/ita-coppa.json';
import cal_ita_coppa from '../data/calendars/ita-coppa.json';
import comp_ger_bundesliga from '../data/competitions/ger-bundesliga.json';
import cal_ger_bundesliga from '../data/calendars/ger-bundesliga.json';
import comp_ger_bundesliga2 from '../data/competitions/ger-bundesliga2.json';
import cal_ger_bundesliga2 from '../data/calendars/ger-bundesliga2.json';
import comp_ger_pokal from '../data/competitions/ger-pokal.json';
import cal_ger_pokal from '../data/calendars/ger-pokal.json';
import comp_fra_ligue1 from '../data/competitions/fra-ligue1.json';
import cal_fra_ligue1 from '../data/calendars/fra-ligue1.json';
import comp_fra_ligue2 from '../data/competitions/fra-ligue2.json';
import cal_fra_ligue2 from '../data/calendars/fra-ligue2.json';
import comp_fra_coupe from '../data/competitions/fra-coupe.json';
import cal_fra_coupe from '../data/calendars/fra-coupe.json';
import clubs_bra from '../data/real/clubs-bra.json';
import fin_bra from '../data/rules/finance-bra.json';
import clubs_eng from '../data/real/clubs-eng.json';
import fin_eng from '../data/rules/finance-eng.json';
import clubs_esp from '../data/real/clubs-esp.json';
import fin_esp from '../data/rules/finance-esp.json';
import clubs_ita from '../data/real/clubs-ita.json';
import fin_ita from '../data/rules/finance-ita.json';
import clubs_ger from '../data/real/clubs-ger.json';
import fin_ger from '../data/rules/finance-ger.json';
import clubs_fra from '../data/real/clubs-fra.json';
import fin_fra from '../data/rules/finance-fra.json';
import players_bra from '../data/real/players-bra.json';
import players_eng from '../data/real/players-eng.json';
import players_esp from '../data/real/players-esp.json';
import players_ita from '../data/real/players-ita.json';
import players_ger from '../data/real/players-ger.json';
import players_fra from '../data/real/players-fra.json';
import {
  calendarTemplateSchema,
  clubFileSchema,
  competitionFileSchema,
  nationSchema,
  parseDataFile,
  simParamsSchema,
  financeRulesSchema,
  ffpRulesSchema,
  squadFileSchema,
  type CalendarTemplate,
  type SquadPlayerFile,
  type ClubFile,
  type CompetitionFile,
  type NationFile,
  type SimParams,
  type FinanceRules,
  type FfpRules,
} from '../data/schemas';
import type { Dataset } from '../state/world';

/**
 * Banco de dados do jogo, validado uma única vez ao carregar. O mundo real
 * (Fase 5) tem o Brasil completo e as cinco grandes ligas; o fictício, só a
 * Série A inventada das Fases 1 a 4, mantida para os testes e saves antigos.
 */
export interface GameData {
  readonly dataset: Dataset;
  readonly nations: readonly NationFile[];
  readonly clubs: readonly ClubFile[];
  /** Ligas antes das copas: as copas usam os clubes das ligas. */
  readonly competitions: readonly CompetitionFile[];
  readonly calendars: Readonly<Record<string, CalendarTemplate>>;
  readonly simParams: Readonly<Record<string, SimParams>>;
  /** Regras financeiras por país (código de 3 letras). */
  readonly financeRules: Readonly<Record<string, FinanceRules>>;
  readonly ffpRules: readonly FfpRules[];
  /** Elencos reais por clube (só no mundo real); clube sem elenco é gerado. */
  readonly squads: Readonly<Record<string, readonly SquadPlayerFile[]>>;
  /** Ano da coleta dos elencos: as datas andam para o ano de início do jogo. */
  readonly squadYear: number;
}

const COMPETITIONS: readonly (readonly [string, unknown])[] = [['bra-serie-a', comp_bra_serie_a], ['bra-serie-b', comp_bra_serie_b], ['bra-serie-c', comp_bra_serie_c], ['bra-copa', comp_bra_copa], ['eng-premier', comp_eng_premier], ['eng-championship', comp_eng_championship], ['eng-fa-cup', comp_eng_fa_cup], ['esp-laliga', comp_esp_laliga], ['esp-laliga2', comp_esp_laliga2], ['esp-copa', comp_esp_copa], ['ita-serie-a', comp_ita_serie_a], ['ita-serie-b', comp_ita_serie_b], ['ita-coppa', comp_ita_coppa], ['ger-bundesliga', comp_ger_bundesliga], ['ger-bundesliga2', comp_ger_bundesliga2], ['ger-pokal', comp_ger_pokal], ['fra-ligue1', comp_fra_ligue1], ['fra-ligue2', comp_fra_ligue2], ['fra-coupe', comp_fra_coupe]];
const CALENDARS: readonly (readonly [string, unknown])[] = [['bra-serie-b', cal_bra_serie_b], ['bra-serie-c', cal_bra_serie_c], ['bra-copa', cal_bra_copa], ['eng-premier', cal_eng_premier], ['eng-championship', cal_eng_championship], ['eng-fa-cup', cal_eng_fa_cup], ['esp-laliga', cal_esp_laliga], ['esp-laliga2', cal_esp_laliga2], ['esp-copa', cal_esp_copa], ['ita-serie-a', cal_ita_serie_a], ['ita-serie-b', cal_ita_serie_b], ['ita-coppa', cal_ita_coppa], ['ger-bundesliga', cal_ger_bundesliga], ['ger-bundesliga2', cal_ger_bundesliga2], ['ger-pokal', cal_ger_pokal], ['fra-ligue1', cal_fra_ligue1], ['fra-ligue2', cal_fra_ligue2], ['fra-coupe', cal_fra_coupe]];
const REAL_CLUBS: readonly (readonly [string, unknown])[] = [['real/clubs-bra.json', clubs_bra], ['real/clubs-eng.json', clubs_eng], ['real/clubs-esp.json', clubs_esp], ['real/clubs-ita.json', clubs_ita], ['real/clubs-ger.json', clubs_ger], ['real/clubs-fra.json', clubs_fra]];
const FINANCE: readonly (readonly [string, unknown])[] = [['rules/finance-bra.json', fin_bra], ['rules/finance-eng.json', fin_eng], ['rules/finance-esp.json', fin_esp], ['rules/finance-ita.json', fin_ita], ['rules/finance-ger.json', fin_ger], ['rules/finance-fra.json', fin_fra]];

const SQUADS: readonly (readonly [string, unknown])[] = [['real/players-bra.json', players_bra], ['real/players-eng.json', players_eng], ['real/players-esp.json', players_esp], ['real/players-ita.json', players_ita], ['real/players-ger.json', players_ger], ['real/players-fra.json', players_fra]];

const cache: Partial<Record<Dataset, GameData>> = {};

export function loadGameData(dataset: Dataset = 'fictional'): GameData {
  const hit = cache[dataset];
  if (hit) return hit;
  const nations = parseDataFile(nationSchema.array(), nationsRaw, 'nations.json');
  const ffpRules = parseDataFile(ffpRulesSchema.array(), ffpRaw, 'rules/ffp.json');
  const sims = [parseDataFile(simParamsSchema, simBraRaw, 'rules/sim-bra.json'), parseDataFile(simParamsSchema, simEurRaw, 'rules/sim-eur.json')];
  const finances = FINANCE.map(([name, raw]) => parseDataFile(financeRulesSchema, raw, name));
  const calendars = [
    parseDataFile(calendarTemplateSchema, calendarRaw, 'calendars/bra-serie-a.json'),
    ...CALENDARS.map(([id, raw]) => parseDataFile(calendarTemplateSchema, raw, `calendars/${id}.json`)),
  ];
  const allCompetitions = COMPETITIONS.map(([id, raw]) => parseDataFile(competitionFileSchema, raw, `competitions/${id}.json`));
  const real = dataset === 'real';
  const clubs = real
    ? REAL_CLUBS.flatMap(([name, raw]) => parseDataFile(clubFileSchema.array(), raw, name))
    : parseDataFile(clubFileSchema.array(), fictionalClubsRaw, 'fictional/clubs-bra-serie-a.json');
  const competitions = (real ? allCompetitions : allCompetitions.filter((c) => c.id === 'bra-serie-a')).sort(
    (a, b) => Number(a.type === 'cup') - Number(b.type === 'cup'),
  );
  validateReferences(clubs, competitions, nations);
  const squadFiles = real ? SQUADS.map(([name, raw]) => parseDataFile(squadFileSchema, raw, name)) : [];
  const squads: Record<string, SquadPlayerFile[]> = {};
  for (const p of squadFiles.flatMap((f) => f.players)) (squads[p.clubId] ??= []).push(p);
  validateSquads(squads, clubs);
  const data: GameData = {
    dataset,
    nations,
    clubs,
    competitions,
    calendars: Object.fromEntries(calendars.map((c) => [c.id, c])),
    simParams: Object.fromEntries(sims.map((s) => [s.id, s])),
    financeRules: Object.fromEntries(finances.filter((f) => real || f.nation === 'BRA').map((f) => [f.nation, f])),
    ffpRules,
    squads,
    squadYear: squadFiles[0]?.snapshotYear ?? 0,
  };
  for (const comp of competitions) {
    if (!data.calendars[comp.calendarId]) throw new Error(`${comp.id}: calendário desconhecido ${comp.calendarId}`);
    if (!data.simParams[comp.simParamsId]) throw new Error(`${comp.id}: simulação desconhecida ${comp.simParamsId}`);
  }
  cache[dataset] = data;
  return data;
}

/** Clubes de uma liga: os marcados com ela ou, sem marca, os do país pela ordem do arquivo. */
export function leagueMembers(clubs: readonly ClubFile[], comp: CompetitionFile): ClubFile[] {
  const tagged = clubs.filter((c) => c.league === comp.id);
  if (tagged.length > 0) return tagged;
  return clubs.filter((c) => c.nation === comp.nation && !c.league).slice(0, comp.teams);
}

/** Checagens que o Zod sozinho não faz: ids únicos e referências válidas. */
export function validateReferences(clubs: readonly ClubFile[], competitions: readonly CompetitionFile[], nations: readonly NationFile[]): void {
  const ids = new Set<string>();
  const nationCodes = new Set(nations.map((n) => n.code));
  const compIds = new Set(competitions.map((c) => c.id));
  for (const club of clubs) {
    if (ids.has(club.id)) throw new Error(`clube duplicado: ${club.id}`);
    ids.add(club.id);
    if (!nationCodes.has(club.nation)) throw new Error(`${club.id}: país desconhecido ${club.nation}`);
    if (club.league && !compIds.has(club.league)) throw new Error(`${club.id}: liga desconhecida ${club.league}`);
  }
  for (const club of clubs) {
    for (const rival of club.rivals) {
      if (!ids.has(rival)) throw new Error(`${club.id}: rival desconhecido ${rival}`);
    }
  }
  for (const comp of competitions) {
    if (comp.type === 'cup') {
      for (const e of comp.entrants ?? []) if (!compIds.has(e)) throw new Error(`${comp.id}: liga desconhecida ${e}`);
      continue;
    }
    const members = leagueMembers(clubs, comp);
    if (members.length !== comp.teams) throw new Error(`${comp.id}: ${members.length} clubes, esperado ${comp.teams}`);
  }
}

/** Elencos: clubes e jogadores únicos, clubes de origem de empréstimo conhecidos. */
export function validateSquads(squads: Readonly<Record<string, readonly SquadPlayerFile[]>>, clubs: readonly ClubFile[]): void {
  const clubIds = new Set(clubs.map((c) => c.id));
  const seen = new Set<string>();
  for (const [clubId, players] of Object.entries(squads)) {
    if (!clubIds.has(clubId)) throw new Error(`elenco de clube desconhecido: ${clubId}`);
    for (const p of players) {
      if (seen.has(p.id)) throw new Error(`jogador duplicado: ${p.id}`);
      seen.add(p.id);
      if (p.loan && !clubIds.has(p.loan.from)) throw new Error(`${p.id}: empréstimo de clube desconhecido ${p.loan.from}`);
      if (p.potential < p.ability) throw new Error(`${p.id}: potencial abaixo da habilidade`);
    }
  }
}
