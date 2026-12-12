/**
 * Extrai os elencos reais de um export aberto do Transfermarkt (o "datalake"
 * de github.com/salimt/football-datasets) para as planilhas do jogo:
 *
 *   node scripts/extract-squads.ts <pasta datalake/transfermarkt>
 *
 * Lê data/csv/tm-clubs.csv (id do clube no jogo → id no Transfermarkt) e grava
 * data/csv/players-<país>.csv, que `npm run data:import` transforma em JSON.
 *
 * Só usa fatos (nome, nascimento, nacionalidade, posição, pé, contrato,
 * empréstimo). A habilidade sai do valor de mercado e da idade pela fórmula
 * inversa de valor do jogo, com uma escala única calibrada para que a média de
 * cada elenco fique perto da que o gerador daria pela reputação do clube.
 * As planilhas ficam editáveis à mão: habilidade e potencial são colunas.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { csvCell, readCsvObjects } from './csv.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const csvDir = join(root, 'data', 'csv');
const source = process.argv[2];
if (!source) throw new Error('uso: node scripts/extract-squads.ts <pasta datalake/transfermarkt>');

/** Data da coleta dos dados: idade e anos de contrato são contados a partir dela. */
const SNAPSHOT = '2025-09-01';
/** Elenco máximo importado (os de maior habilidade). */
const MAX_SQUAD = 30;

const COUNTRY: Record<string, string> = {
  Albania: 'ALB', Algeria: 'ALG', Andorra: 'AND', Angola: 'ANG', Argentina: 'ARG', Armenia: 'ARM', Australia: 'AUS', Austria: 'AUT',
  Azerbaijan: 'AZE', Bangladesh: 'BAN', Belgium: 'BEL', Benin: 'BEN', Bolivia: 'BOL', 'Bosnia-Herzegovina': 'BIH', Brazil: 'BRA',
  Bulgaria: 'BUL', 'Burkina Faso': 'BFA', Burundi: 'BDI', Cameroon: 'CMR', Canada: 'CAN', 'Cape Verde': 'CPV',
  'Central African Republic': 'CTA', Chile: 'CHI', Colombia: 'COL', Comoros: 'COM', Congo: 'CGO', "Cote d'Ivoire": 'CIV',
  Croatia: 'CRO', Curacao: 'CUW', Cyprus: 'CYP', 'Czech Republic': 'CZE', 'DR Congo': 'COD', Denmark: 'DEN',
  'Dominican Republic': 'DOM', Ecuador: 'ECU', Egypt: 'EGY', England: 'ENG', 'Equatorial Guinea': 'EQG', Estonia: 'EST',
  Finland: 'FIN', France: 'FRA', 'French Guiana': 'GUF', Gabon: 'GAB', Georgia: 'GEO', Germany: 'GER', Ghana: 'GHA', Greece: 'GRE',
  Guadeloupe: 'GLP', Guinea: 'GUI', 'Guinea-Bissau': 'GNB', Haiti: 'HAI', Honduras: 'HON', Hungary: 'HUN', Iceland: 'ISL',
  Indonesia: 'IDN', Iran: 'IRN', Ireland: 'IRL', Israel: 'ISR', Italy: 'ITA', Jamaica: 'JAM', Japan: 'JPN', Jordan: 'JOR',
  Kenya: 'KEN', 'Korea, South': 'KOR', Kosovo: 'KVX', Latvia: 'LVA', Lebanon: 'LBN', Libya: 'LBY', Lithuania: 'LTU',
  Luxembourg: 'LUX', Madagascar: 'MAD', Mali: 'MLI', Malta: 'MLT', Martinique: 'MTQ', Mauritania: 'MTN', Mexico: 'MEX',
  Moldova: 'MDA', Montenegro: 'MNE', Morocco: 'MAR', Mozambique: 'MOZ', Namibia: 'NAM', Netherlands: 'NED', 'New Zealand': 'NZL',
  Niger: 'NIG', Nigeria: 'NGA', 'North Macedonia': 'MKD', 'Northern Ireland': 'NIR', Norway: 'NOR', Panama: 'PAN',
  Paraguay: 'PAR', Peru: 'PER', Philippines: 'PHI', Poland: 'POL', Portugal: 'POR', Romania: 'ROU', Russia: 'RUS',
  'Saudi Arabia': 'KSA', Scotland: 'SCO', Senegal: 'SEN', Serbia: 'SRB', 'Sierra Leone': 'SLE', Slovakia: 'SVK', Slovenia: 'SVN',
  'South Africa': 'RSA', Spain: 'ESP', Suriname: 'SUR', Sweden: 'SWE', Switzerland: 'SUI', Syria: 'SYR', Tanzania: 'TAN',
  Thailand: 'THA', 'The Gambia': 'GAM', Togo: 'TOG', 'Trinidad and Tobago': 'TRI', Tunisia: 'TUN', Türkiye: 'TUR', Uganda: 'UGA',
  Ukraine: 'UKR', 'United Arab Emirates': 'UAE', 'United States': 'USA', Uruguay: 'URU', Uzbekistan: 'UZB', Venezuela: 'VEN',
  Wales: 'WAL', Zambia: 'ZAM', Zimbabwe: 'ZIM',
};

const POSITION: Record<string, string> = {
  Goalkeeper: 'GK', 'Defender - Centre-Back': 'CB', 'Defender - Sweeper': 'CB', 'Defender - Right-Back': 'RB',
  'Defender - Left-Back': 'LB', Defender: 'CB', 'Midfield - Defensive Midfield': 'DM', 'Midfield - Central Midfield': 'CM',
  'Midfield - Attacking Midfield': 'AM', 'Midfield - Right Midfield': 'RW', 'Midfield - Left Midfield': 'LW', Midfield: 'CM',
  'Attack - Right Winger': 'RW', 'Attack - Left Winger': 'LW', 'Attack - Centre-Forward': 'ST', 'Attack - Second Striker': 'ST',
  Attack: 'ST',
};

const read = (path: string) => readCsvObjects(readFileSync(path, 'utf8'));
const years = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / (365.25 * 86_400_000);
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const isDate = (s: string | undefined): s is string => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);

// Mesmo fator de idade do jogo (src/engine/market/valuation.ts).
function ageValueFactor(age: number): number {
  if (age < 21) return 1.25;
  if (age <= 27) return 1;
  if (age <= 30) return 0.8;
  if (age <= 33) return 0.5;
  return 0.25;
}
const growth = (age: number) => (age <= 23 ? (24 - age) * 5 : age <= 26 ? 4 : 0);

/**
 * Inversa de `marketValue`: valor = 30 mil × e^((base − 80)/14) × fator de idade,
 * com base = (2·hab + pot)/3 para menores de 23. `scale` leva euros reais à
 * economia do jogo.
 */
function abilityFromValue(valueEur: number, age: number, scale: number): number {
  const base = 80 + 14 * Math.log((valueEur * scale) / (30_000 * ageValueFactor(age)));
  const raw = age < 23 ? base - growth(age) / 3 : base;
  // Acima de 150 a escala comprime: sem isso, metade das estrelas encosta no teto.
  return raw <= 150 ? raw : 150 + 60 * (1 - Math.exp(-(raw - 150) / 60));
}

interface Club { id: string; nation: string; reputation: number }
const clubs = new Map<string, Club>();
for (const code of ['bra', 'eng', 'esp', 'ita', 'ger', 'fra']) {
  for (const c of read(join(csvDir, `clubs-${code}.csv`))) clubs.set(c['id']!, { id: c['id']!, nation: code.toUpperCase(), reputation: Number(c['reputation']) });
}
const byTm = new Map(read(join(csvDir, 'tm-clubs.csv')).map((r) => [r['tmId']!, r['club']!]));

const values = new Map(read(join(source, 'player_latest_market_value', 'player_latest_market_value.csv')).map((r) => [r['player_id']!, Number(r['value'])]));

interface Row {
  id: string; club: string; knownAs: string; firstName: string; lastName: string; birthDate: string; nationality: string;
  position: string; foot: string; contractEnd: string; loanFrom: string; loanUntil: string; valueEur: number; age: number;
}
const rows: Row[] = [];
const unknownCountries = new Set<string>();
for (const p of read(join(source, 'player_profiles', 'player_profiles.csv'))) {
  const club = byTm.get(p['current_club_id'] ?? '');
  if (!club || !isDate(p['date_of_birth']) || p['date_of_death']) continue;
  const country = (p['citizenship'] ?? '').split('  ')[0]!.trim();
  const nationality = COUNTRY[country];
  if (!nationality) {
    unknownCountries.add(country);
    continue;
  }
  const display = (p['player_name'] ?? '').replace(/\s*\(\d+\)\s*$/, '').trim() || (p['player_slug'] ?? '').split('-').filter(Boolean).map((w) => w[0]!.toUpperCase() + w.slice(1)).join(' ');
  // Alguns registros vêm sem nome: o endereço do perfil (nico-oreilly) dá um.
  if (!display) continue;
  const full = (p['name_in_home_country'] || display).trim().split(/\s+/);
  const parts = display.split(/\s+/);
  const single = parts.length === 1;
  const loanParent = byTm.get(p['on_loan_from_club_id'] ?? '');
  // Emprestado de um clube do jogo: o contrato é com o dono e o empréstimo acaba em `contract_expires`.
  const contractEnd = loanParent ? p['contract_there_expires'] : p['contract_expires'];
  rows.push({
    id: `tm${p['player_id']}`,
    club,
    knownAs: single ? display : '',
    firstName: single ? full[0]! : parts[0]!,
    lastName: single ? (full.length > 1 ? full[full.length - 1]! : display) : parts.slice(1).join(' '),
    birthDate: p['date_of_birth']!,
    nationality,
    position: POSITION[p['position'] ?? ''] ?? 'CM',
    foot: p['foot'] === 'left' ? 'left' : p['foot'] === 'both' ? 'both' : 'right',
    contractEnd: isDate(contractEnd) ? contractEnd : '',
    loanFrom: loanParent && isDate(p['contract_expires']) ? loanParent : '',
    loanUntil: loanParent && isDate(p['contract_expires']) ? p['contract_expires']! : '',
    valueEur: values.get(p['player_id'] ?? '') ?? 0,
    age: Math.floor(years(p['date_of_birth']!, SNAPSHOT)),
  });
}
if (unknownCountries.size) console.warn('países sem código:', [...unknownCountries].join(', '));

const byClub = new Map<string, Row[]>();
for (const r of rows) byClub.set(r.club, [...(byClub.get(r.club) ?? []), r]);

/** Sem valor de mercado: metade do menor valor do elenco (mínimo € 25 mil). */
function valueOf(r: Row, squad: Row[]): number {
  if (r.valueEur > 0) return r.valueEur;
  const known = squad.map((x) => x.valueEur).filter((v) => v > 0);
  return Math.max(25_000, (known.length ? Math.min(...known) : 50_000) / 2);
}

function squadMean(squad: Row[], scale: number): number {
  const abilities = squad.map((r) => clamp(abilityFromValue(valueOf(r, squad), r.age, scale), 40, 190)).sort((a, b) => b - a).slice(0, MAX_SQUAD);
  return abilities.reduce((s, a) => s + a, 0) / abilities.length;
}

// Média que o gerador daria (72 + 0,85 × reputação, menos o peso dos muito jovens e veteranos).
const target = (c: Club) => 72 + 0.85 * c.reputation - 3;
const full = [...byClub.entries()].filter(([, s]) => s.length >= 18);
const err = (scale: number) => full.reduce((s, [id, squad]) => s + (squadMean(squad, scale) - target(clubs.get(id)!)), 0);
let lo = 1e-4;
let hi = 1;
for (let i = 0; i < 60; i++) {
  const mid = Math.sqrt(lo * hi);
  if (err(mid) > 0) hi = mid;
  else lo = mid;
}
const scale = Math.sqrt(lo * hi);
console.log(`escala de valor: ${scale.toFixed(4)} (1 € real = ${scale.toFixed(3)} € no jogo)`);

const HEADER = ['id', 'club', 'knownAs', 'firstName', 'lastName', 'birthDate', 'nationality', 'position', 'foot', 'contractEnd', 'loanFrom', 'loanUntil', 'ability', 'potential', 'valueEur'];
for (const code of ['bra', 'eng', 'esp', 'ita', 'ger', 'fra']) {
  const lines = [HEADER.join(',')];
  let count = 0;
  for (const club of [...clubs.values()].filter((c) => c.nation === code.toUpperCase())) {
    const squad = byClub.get(club.id) ?? [];
    const rated = squad
      .map((r) => {
        const ability = Math.round(clamp(abilityFromValue(valueOf(r, squad), r.age, scale), 40, 190));
        return { r, ability, potential: Math.round(clamp(ability + growth(r.age), ability, 200)) };
      })
      .sort((a, b) => b.ability - a.ability || (a.r.id < b.r.id ? -1 : 1))
      .slice(0, MAX_SQUAD);
    for (const { r, ability, potential } of rated) {
      lines.push([r.id, r.club, r.knownAs, r.firstName, r.lastName, r.birthDate, r.nationality, r.position, r.foot, r.contractEnd, r.loanFrom, r.loanUntil, ability, potential, r.valueEur].map(csvCell).join(','));
      count++;
    }
    const gap = squadMean(squad, scale) - target(club);
    if (squad.length < 18 || Math.abs(gap) > 25) console.log(`  ${club.id}: ${squad.length} jogadores, média ${gap >= 0 ? '+' : ''}${gap.toFixed(0)} em relação à reputação`);
  }
  writeFileSync(join(csvDir, `players-${code}.csv`), lines.join('\n') + '\n');
  console.log(`players-${code}.csv: ${count} jogadores`);
}
