import { calculateScore, speedPoints } from './power-up.registry';

describe('speedPoints', () => {
  it('starts at 10 and falls with the clock', () => {
    expect(speedPoints(10_000, 10_000)).toBe(10);
    expect(speedPoints(9_000, 10_000)).toBe(9);
    expect(speedPoints(5_000, 10_000)).toBe(5);
    expect(speedPoints(1_000, 10_000)).toBe(1);
    expect(speedPoints(0, 10_000)).toBe(0);
  });

  it('spreads the same 10 points across a longer question', () => {
    expect(speedPoints(20_000, 20_000)).toBe(10);
    expect(speedPoints(10_000, 20_000)).toBe(5);
    expect(speedPoints(2_000, 20_000)).toBe(1);
  });
});

describe('calculateScore', () => {
  it.each([
    [0, 10],
    [5, 20],
    [10, 30],
    [20, 50],
    [50, 110],
  ])('doubles a 5-point correct answer from %i to %i', (currentScore, expected) => {
    const result = calculateScore({
      currentScore,
      isCorrect: true,
      basePoints: 5,
      activePowerUps: ['double_points'],
    });
    expect(result).toMatchObject({
      basePoints: 5,
      multiplier: 2,
      newScore: expected,
      awardedPoints: expected - currentScore,
      appliedPowerUp: 'double_points',
    });
  });

  it('doubles the speed points that were actually earned', () => {
    expect(
      calculateScore({ currentScore: 0, isCorrect: true, basePoints: 10, activePowerUps: ['double_points'] }),
    ).toMatchObject({ basePoints: 10, newScore: 20, awardedPoints: 20, appliedPowerUp: 'double_points' });
    expect(
      calculateScore({ currentScore: 10, isCorrect: true, basePoints: 7, activePowerUps: ['double_points'] }),
    ).toMatchObject({ newScore: 34, awardedPoints: 24 });
  });

  it('awards the speed points for a correct answer without a power-up', () => {
    expect(
      calculateScore({ currentScore: 10, isCorrect: true, basePoints: 8, activePowerUps: [] }),
    ).toMatchObject({
      basePoints: 8,
      multiplier: 1,
      awardedPoints: 8,
      newScore: 18,
      appliedPowerUp: null,
    });
  });

  it('awards nothing for an incorrect answer even when Double Points is active', () => {
    expect(
      calculateScore({ currentScore: 20, isCorrect: false, basePoints: 10, activePowerUps: ['double_points'] }),
    ).toMatchObject({
      basePoints: 0,
      awardedPoints: 0,
      newScore: 20,
      appliedPowerUp: null,
    });
  });

  it('does not double a correct answer that earned no speed points', () => {
    expect(
      calculateScore({ currentScore: 12, isCorrect: true, basePoints: 0, activePowerUps: ['double_points'] }).newScore,
    ).toBe(12);
  });
});
