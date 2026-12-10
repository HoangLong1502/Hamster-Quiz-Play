import { hasSoleLeader, pairRound } from './duel';

describe('pairRound', () => {
  const four = ['a', 'b', 'c', 'd'];

  it('gives every pair a turn before anyone repeats', () => {
    const seen = new Set<string>();
    for (let round = 0; round < 3; round += 1) {
      const { pairs, bye } = pairRound(four, round);
      expect(bye).toBeNull();
      expect(pairs).toHaveLength(2);
      for (const pair of pairs) {
        const key = pair.join(':');
        expect(seen.has(key)).toBe(false);
        seen.add(key);
      }
    }
    expect(seen.size).toBe(6);
  });

  it('does not keep the same two players together every round', () => {
    const first = pairRound(four, 0).pairs.map((pair) => pair.join(':')).sort().join('|');
    const second = pairRound(four, 1).pairs.map((pair) => pair.join(':')).sort().join('|');
    expect(first).not.toBe(second);
  });

  it('rotates the bye and the opponent when the room has three players', () => {
    const byes: string[] = [];
    const matches: string[] = [];
    for (let round = 0; round < 3; round += 1) {
      const { pairs, bye } = pairRound(['a', 'b', 'c'], round);
      expect(pairs).toHaveLength(1);
      byes.push(bye ?? '');
      matches.push(pairs[0].join(':'));
    }
    expect(new Set(byes).size).toBe(3);
    expect(new Set(matches).size).toBe(3);
  });
});

describe('hasSoleLeader', () => {
  it('is true only when one score is strictly ahead', () => {
    expect(hasSoleLeader([2, 1, 0])).toBe(true);
    expect(hasSoleLeader([2, 2, 0])).toBe(false);
    expect(hasSoleLeader([])).toBe(false);
  });
});
