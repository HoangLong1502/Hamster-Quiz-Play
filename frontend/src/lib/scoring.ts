export const SPEED_POINT_MAX = 10;

/** Matches the server: 10 points at the start of the question, 0 when time runs out. */
export function speedPoints(remainingMs: number, durationMs: number): number {
  if (remainingMs <= 0 || durationMs <= 0) return 0;
  const ratio = Math.min(1, remainingMs / durationMs);
  return Math.min(SPEED_POINT_MAX, Math.ceil(ratio * SPEED_POINT_MAX));
}
