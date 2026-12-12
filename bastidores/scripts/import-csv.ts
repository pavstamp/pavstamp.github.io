/**
 * Importa planilhas CSV para o formato do jogo (GDD 11.1).
 *
 *   npm run data:import
 *
 * Lê data/csv/clubs-<país>.csv e grava src/engine/data/real/clubs-<país>.json,
 * validando cada clube com o mesmo esquema que o jogo usa ao carregar. Uma
 * linha inválida para a importação com o arquivo, a linha e o campo.
 *
 * Colunas: id, name, popularName, shortName, nickname, city, state, primary,
 * secondary, stadium, capacity, reputation, model, fans, league, rivals
 * (rivais separados por ponto e vírgula). Campos vazios ficam de fora.
 *
 * Também lê data/csv/players-<país>.csv (elencos reais, ver
 * scripts/extract-squads.ts) e grava src/engine/data/real/players-<país>.json.
 * Colunas: id, club, knownAs, firstName, lastName, birthDate, nationality,
 * position, foot, contractEnd, loanFrom, loanUntil, ability, potential.
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { clubFileSchema, squadFileSchema } from '../src/engine/data/schemas.ts';
import { parseCsv } from './csv.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const csvDir = join(root, 'data', 'csv');
const outDir = join(root, 'src', 'engine', 'data', 'real');

const NATION_BY_FILE: Record<string, string> = { bra: 'BRA', eng: 'ENG', esp: 'ESP', ita: 'ITA', ger: 'GER', fra: 'FRA' };

function clubFromRow(row: Record<string, string>, nation: string): Record<string, unknown> {
  const out: Record<string, unknown> = {
    id: row['id'],
    name: row['name'],
    popularName: row['popularName'],
    shortName: row['shortName'],
    city: row['city'],
    nation,
    colors: { primary: row['primary'], secondary: row['secondary'] },
    stadium: { name: row['stadium'], capacity: Number(row['capacity']) },
    reputation: Number(row['reputation']),
    model: row['model'],
    fanBaseThousands: Number(row['fans']),
    rivals: (row['rivals'] ?? '').split(';').filter(Boolean),
  };
  if (row['nickname']) out['nickname'] = row['nickname'];
  if (row['state']) out['state'] = row['state'];
  if (row['league']) out['league'] = row['league'];
  return out;
}

let failed = false;
for (const file of readdirSync(csvDir).filter((f) => /^clubs-[a-z]{3}\.csv$/.test(f)).sort()) {
  const code = basename(file, '.csv').slice('clubs-'.length);
  const nation = NATION_BY_FILE[code];
  if (!nation) throw new Error(`${file}: país sem código conhecido`);
  const [header, ...rows] = parseCsv(readFileSync(join(csvDir, file), 'utf8'));
  if (!header) continue;
  const clubs: unknown[] = [];
  rows.forEach((cells, i) => {
    const row = Object.fromEntries(header.map((h, j) => [h, cells[j] ?? '']));
    const parsed = clubFileSchema.safeParse(clubFromRow(row, nation));
    if (!parsed.success) {
      failed = true;
      for (const issue of parsed.error.issues) console.error(`${file}:${i + 2} ${issue.path.join('.')}: ${issue.message}`);
      return;
    }
    clubs.push(clubFromRow(row, nation));
  });
  writeFileSync(join(outDir, `clubs-${code}.json`), JSON.stringify(clubs, null, 1) + '\n');
  console.log(`${file} → clubs-${code}.json (${clubs.length} clubes)`);
}
/** Ano da coleta dos elencos (scripts/extract-squads.ts). */
const SNAPSHOT_YEAR = 2025;

function playerFromRow(row: Record<string, string>): Record<string, unknown> {
  const out: Record<string, unknown> = {
    id: row['id'],
    clubId: row['club'],
    firstName: row['firstName'],
    lastName: row['lastName'],
    birthDate: row['birthDate'],
    nationality: row['nationality'],
    position: row['position'],
    foot: row['foot'],
    ability: Number(row['ability']),
    potential: Number(row['potential']),
  };
  if (row['knownAs']) out['knownAs'] = row['knownAs'];
  if (row['contractEnd']) out['contractEnd'] = row['contractEnd'];
  if (row['loanFrom'] && row['loanUntil']) out['loan'] = { from: row['loanFrom'], until: row['loanUntil'] };
  return out;
}

for (const file of readdirSync(csvDir).filter((f) => /^players-[a-z]{3}\.csv$/.test(f)).sort()) {
  const code = basename(file, '.csv').slice('players-'.length);
  const [header, ...rows] = parseCsv(readFileSync(join(csvDir, file), 'utf8'));
  if (!header) continue;
  const squad = { snapshotYear: SNAPSHOT_YEAR, players: rows.map((cells) => playerFromRow(Object.fromEntries(header.map((h, j) => [h, cells[j] ?? ''])))) };
  const parsed = squadFileSchema.safeParse(squad);
  if (!parsed.success) {
    failed = true;
    for (const issue of parsed.error.issues.slice(0, 20)) {
      const [, index] = issue.path;
      console.error(`${file}:${typeof index === 'number' ? index + 2 : '?'} ${issue.path.slice(2).join('.')}: ${issue.message}`);
    }
    continue;
  }
  // Uma linha por jogador: o arquivo fica legível sem pesar no pacote.
  writeFileSync(join(outDir, `players-${code}.json`), `{"snapshotYear":${SNAPSHOT_YEAR},"players":[\n${squad.players.map((p) => JSON.stringify(p)).join(',\n')}\n]}\n`);
  console.log(`${file} → players-${code}.json (${squad.players.length} jogadores)`);
}
if (failed) process.exit(1);
