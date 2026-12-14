export const POWER_UP_TYPES = ['double_points', 'attack', 'steal'] as const;

export const QUESTION_CARDS: Record<Exclude<PowerUpType, never>, { name: string; description: string }> = {
  double_points: { name: 'X2 điểm', description: 'Trả lời đúng được 10 điểm thay vì 5.' },
  attack: { name: 'Thẻ tấn công', description: 'Trả lời đúng thì chọn một nhóm khác để trừ 5 điểm.' },
  steal: { name: 'Thẻ cướp điểm', description: 'Trả lời đúng thì lấy 5 điểm từ một nhóm khác.' },
};
export type PowerUpType = (typeof POWER_UP_TYPES)[number];

export const SPEED_POINT_MAX = 10;

/** Points for a correct answer: 10 at the start of the question, falling to 0 as time runs out. */
export function speedPoints(remainingMs: number, durationMs: number): number {
  if (remainingMs <= 0 || durationMs <= 0) return 0;
  const ratio = Math.min(1, remainingMs / durationMs);
  return Math.min(SPEED_POINT_MAX, Math.ceil(ratio * SPEED_POINT_MAX));
}

export interface ScoreInput {
  currentScore: number;
  isCorrect: boolean;
  /** Speed points for this answer. Ignored when the answer is wrong. */
  basePoints: number;
  activePowerUps: PowerUpType[];
}

export interface ScoreOutput {
  basePoints: number;
  multiplier: number;
  awardedPoints: number;
  newScore: number;
  appliedPowerUp: PowerUpType | null;
}

interface ScorerInput {
  currentScore: number;
  basePoints: number;
  provisionalScore: number;
}

interface ScorerOutput {
  newScore: number;
  multiplier: number;
  awardedPoints: number;
}

export interface PowerUpScorer {
  type: PowerUpType;
  name: string;
  description: string;
  /**
   * Receives the original score and the provisional score.
   * Double Points uses the original score because its rule is
   * (current score + speed points) × 2, not a stack on top of another modifier.
   */
  score(input: ScorerInput): ScorerOutput;
}

class DoublePointsScorer implements PowerUpScorer {
  readonly type = 'double_points' as const;
  readonly name = 'Double Points';
  readonly description = 'A correct answer sets the score to (current score + speed points) × 2.';

  score(input: ScorerInput): ScorerOutput {
    const newScore = (input.currentScore + input.basePoints) * 2;
    return {
      newScore,
      multiplier: 2,
      awardedPoints: newScore - input.currentScore,
    };
  }
}

const SCORERS = new Map<PowerUpType, PowerUpScorer>([['double_points', new DoublePointsScorer()]]);

export function listPowerUpCatalog(): Array<{ type: PowerUpType; name: string; description: string }> {
  return POWER_UP_TYPES.map((type) => ({ type, ...QUESTION_CARDS[type] }));
}

export function getPowerUpScorer(type: string): PowerUpScorer | null {
  if (!isPowerUpType(type)) return null;
  return SCORERS.get(type) ?? null;
}

export function isPowerUpType(type: string): type is PowerUpType {
  return (POWER_UP_TYPES as readonly string[]).includes(type);
}

export function calculateScore(input: ScoreInput): ScoreOutput {
  if (!Number.isInteger(input.currentScore) || input.currentScore < 0) {
    throw new Error('Current score must be a non-negative integer.');
  }

  const basePoints = Math.max(0, Math.floor(input.basePoints));
  if (!input.isCorrect || basePoints <= 0) {
    return {
      basePoints: 0,
      multiplier: 1,
      awardedPoints: 0,
      newScore: input.currentScore,
      appliedPowerUp: null,
    };
  }

  let result: ScoreOutput = {
    basePoints,
    multiplier: 1,
    awardedPoints: basePoints,
    newScore: input.currentScore + basePoints,
    appliedPowerUp: null,
  };

  const active = [...new Set(input.activePowerUps)];
  for (const type of active) {
    const scorer = SCORERS.get(type);
    if (!scorer) continue;
    const next = scorer.score({
      currentScore: input.currentScore,
      basePoints,
      provisionalScore: result.newScore,
    });
    result = {
      basePoints,
      multiplier: next.multiplier,
      awardedPoints: next.awardedPoints,
      newScore: next.newScore,
      appliedPowerUp: type,
    };
  }

  return result;
}
