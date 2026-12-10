import { seededShuffle } from './seeded-shuffle';

describe('seededShuffle', () => {
  const answers = ['A', 'B', 'C', 'D'];

  it('returns the same order for the same seed', () => {
    expect(seededShuffle(answers, 'session:question')).toEqual(
      seededShuffle(answers, 'session:question'),
    );
  });

  it('keeps every item exactly once', () => {
    const shuffled = seededShuffle(answers, 'room-1:q-1');
    expect(shuffled).toHaveLength(4);
    expect(new Set(shuffled)).toEqual(new Set(answers));
  });

  it('can produce a different order for a different seed', () => {
    const left = seededShuffle(answers, 'alpha');
    const right = seededShuffle(answers, 'beta');
    expect(left.join('')).not.toBe(right.join(''));
  });
});
