import type { Competition, Fixture } from '../state/world';

export interface StandingRow {
  readonly clubId: string;
  position: number;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  points: number;
  /** Últimos resultados, do mais antigo ao mais recente (máx. 5). */
  form: ('W' | 'D' | 'L')[];
}

export function goalDifference(row: StandingRow): number {
  return row.goalsFor - row.goalsAgainst;
}

/** Classificação de uma liga a partir dos jogos já disputados. */
export function computeStandings(competition: Competition, fixtures: readonly Fixture[]): StandingRow[] {
  const rows = new Map<string, StandingRow>();
  for (const clubId of competition.clubIds) {
    rows.set(clubId, { clubId, position: 0, played: 0, won: 0, drawn: 0, lost: 0, goalsFor: 0, goalsAgainst: 0, points: 0, form: [] });
  }
  const played = fixtures
    .filter((f) => f.competitionId === competition.id && f.score)
    .sort((a, b) => a.date - b.date);
  const { win, draw, loss } = competition.points;
  for (const f of played) {
    const [hg, ag] = f.score as [number, number];
    const home = rows.get(f.homeId);
    const away = rows.get(f.awayId);
    if (!home || !away) continue;
    home.played++;
    away.played++;
    home.goalsFor += hg;
    home.goalsAgainst += ag;
    away.goalsFor += ag;
    away.goalsAgainst += hg;
    if (hg > ag) {
      home.won++;
      away.lost++;
      home.points += win;
      away.points += loss;
      push(home, 'W');
      push(away, 'L');
    } else if (hg < ag) {
      away.won++;
      home.lost++;
      away.points += win;
      home.points += loss;
      push(home, 'L');
      push(away, 'W');
    } else {
      home.drawn++;
      away.drawn++;
      home.points += draw;
      away.points += draw;
      push(home, 'D');
      push(away, 'D');
    }
  }

  const headToHead = (a: string, b: string): number => {
    let pa = 0;
    let pb = 0;
    for (const f of played) {
      if (!((f.homeId === a && f.awayId === b) || (f.homeId === b && f.awayId === a))) continue;
      const [hg, ag] = f.score as [number, number];
      const aGoals = f.homeId === a ? hg : ag;
      const bGoals = f.homeId === a ? ag : hg;
      if (aGoals > bGoals) pa += win;
      else if (aGoals < bGoals) pb += win;
      else {
        pa += draw;
        pb += draw;
      }
    }
    return pb - pa;
  };

  const sorted = [...rows.values()].sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    for (const rule of competition.tiebreakers) {
      const diff =
        rule === 'wins'
          ? b.won - a.won
          : rule === 'goalDifference'
            ? goalDifference(b) - goalDifference(a)
            : rule === 'goalsFor'
              ? b.goalsFor - a.goalsFor
              : headToHead(a.clubId, b.clubId);
      if (diff !== 0) return diff;
    }
    return a.clubId.localeCompare(b.clubId);
  });
  sorted.forEach((row, i) => (row.position = i + 1));
  return sorted;
}

function push(row: StandingRow, result: 'W' | 'D' | 'L') {
  row.form.push(result);
  if (row.form.length > 5) row.form.shift();
}
