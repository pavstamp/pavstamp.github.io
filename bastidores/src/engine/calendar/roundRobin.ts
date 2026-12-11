/**
 * Turno e returno pelo método do círculo. Cada time joga uma vez por rodada,
 * enfrenta cada adversário uma vez por turno, e o returno inverte o mando.
 * O mando alterna rodada a rodada (no máximo duas seguidas iguais).
 */
export type Pairing = readonly [home: string, away: string];

export function singleRoundRobin(teams: readonly string[]): Pairing[][] {
  if (teams.length < 2) throw new RangeError('need at least two teams');
  if (teams.length % 2 !== 0) throw new RangeError('team count must be even');
  const n = teams.length;
  const rotating = teams.slice(1);
  const fixed = teams[0] as string;
  const rounds: Pairing[][] = [];
  for (let r = 0; r < n - 1; r++) {
    const circle = [fixed, ...rotating];
    const pairs: Pairing[] = [];
    for (let i = 0; i < n / 2; i++) {
      const a = circle[i] as string;
      const b = circle[n - 1 - i] as string;
      // Quem está na metade de cima do círculo é mandante nas rodadas pares;
      // com a rotação, ninguém passa de dois jogos seguidos com o mesmo mando.
      const aHome = r % 2 === 0;
      pairs.push(aHome ? [a, b] : [b, a]);
    }
    rounds.push(pairs);
    rotating.unshift(rotating.pop() as string);
  }
  return rounds;
}

export function doubleRoundRobin(teams: readonly string[]): Pairing[][] {
  const first = singleRoundRobin(teams);
  const second = first.map((round) => round.map(([h, a]) => [a, h] as Pairing));
  return [...first, ...second];
}
