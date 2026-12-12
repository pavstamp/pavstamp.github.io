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
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { clubFileSchema } from '../src/engine/data/schemas.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const csvDir = join(root, 'data', 'csv');
const outDir = join(root, 'src', 'engine', 'data', 'real');

const NATION_BY_FILE: Record<string, string> = { bra: 'BRA', eng: 'ENG', esp: 'ESP', ita: 'ITA', ger: 'GER', fra: 'FRA' };

/** CSV simples: vírgula como separador, aspas duplas para campos com vírgula. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  for (const line of text.split(/\r?\n/)) {
    if (line.trim() === '') continue;
    const cells: string[] = [];
    let cell = '';
    let quoted = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (quoted) {
        if (ch === '"' && line[i + 1] === '"') {
          cell += '"';
          i++;
        } else if (ch === '"') quoted = false;
        else cell += ch;
      } else if (ch === '"') quoted = true;
      else if (ch === ',') {
        cells.push(cell);
        cell = '';
      } else cell += ch;
    }
    cells.push(cell);
    rows.push(cells.map((c) => c.trim()));
  }
  return rows;
}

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
if (failed) process.exit(1);
