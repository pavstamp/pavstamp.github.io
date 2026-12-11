import calendarRaw from '../data/calendars/bra-serie-a.json';
import competitionRaw from '../data/competitions/bra-serie-a.json';
import clubsRaw from '../data/fictional/clubs-bra-serie-a.json';
import nationsRaw from '../data/nations.json';
import simBraRaw from '../data/rules/sim-bra.json';
import {
  calendarTemplateSchema,
  clubFileSchema,
  competitionFileSchema,
  nationSchema,
  parseDataFile,
  simParamsSchema,
  type CalendarTemplate,
  type ClubFile,
  type CompetitionFile,
  type NationFile,
  type SimParams,
} from '../data/schemas';

/**
 * Banco de dados do jogo, validado uma única vez ao carregar. Até a Fase 5
 * os clubes são fictícios; os arquivos reais entram com o mesmo formato.
 */
export interface GameData {
  readonly nations: readonly NationFile[];
  readonly clubs: readonly ClubFile[];
  readonly competitions: readonly CompetitionFile[];
  readonly calendars: Readonly<Record<string, CalendarTemplate>>;
  readonly simParams: Readonly<Record<string, SimParams>>;
}

let cached: GameData | null = null;

export function loadGameData(): GameData {
  if (cached) return cached;
  const nations = parseDataFile(nationSchema.array(), nationsRaw, 'nations.json');
  const clubs = parseDataFile(clubFileSchema.array(), clubsRaw, 'fictional/clubs-bra-serie-a.json');
  const competition = parseDataFile(competitionFileSchema, competitionRaw, 'competitions/bra-serie-a.json');
  const calendar = parseDataFile(calendarTemplateSchema, calendarRaw, 'calendars/bra-serie-a.json');
  const sim = parseDataFile(simParamsSchema, simBraRaw, 'rules/sim-bra.json');
  validateReferences(clubs, [competition], nations);
  cached = {
    nations,
    clubs,
    competitions: [competition],
    calendars: { [calendar.id]: calendar },
    simParams: { [sim.id]: sim },
  };
  return cached;
}

/** Checagens que o Zod sozinho não faz: ids únicos e referências válidas. */
export function validateReferences(clubs: readonly ClubFile[], competitions: readonly CompetitionFile[], nations: readonly NationFile[]): void {
  const ids = new Set<string>();
  const nationCodes = new Set(nations.map((n) => n.code));
  for (const club of clubs) {
    if (ids.has(club.id)) throw new Error(`clube duplicado: ${club.id}`);
    ids.add(club.id);
    if (!nationCodes.has(club.nation)) throw new Error(`${club.id}: país desconhecido ${club.nation}`);
  }
  for (const club of clubs) {
    for (const rival of club.rivals) {
      if (!ids.has(rival)) throw new Error(`${club.id}: rival desconhecido ${rival}`);
    }
  }
  for (const comp of competitions) {
    const members = clubs.filter((c) => c.nation === comp.nation);
    if (members.length < comp.teams) throw new Error(`${comp.id}: faltam clubes (${members.length}/${comp.teams})`);
  }
}
