import type { SabotageType } from './game.types';

export function pairRound(playerIds: string[], round: number): { pairs: [string, string][]; bye: string | null } {
  const ids = [...new Set(playerIds)].sort();
  if (ids.length < 2) return { pairs: [], bye: ids[0] ?? null };
  if (ids.length % 2 === 1) ids.push('__bye__');
  const count = ids.length;
  const rotation = round % (count - 1);
  const tail = ids.slice(1);
  const circle = [ids[0], ...tail.slice(rotation), ...tail.slice(0, rotation)];
  const pairs: [string, string][] = [];
  let bye: string | null = null;
  for (let index = 0; index < count / 2; index += 1) {
    const left = circle[index];
    const right = circle[count - 1 - index];
    if (left === '__bye__') bye = right;
    else if (right === '__bye__') bye = left;
    else pairs.push(left < right ? [left, right] : [right, left]);
  }
  return { pairs, bye };
}

export function hasSoleLeader(scores: number[]) {
  if (scores.length === 0) return false;
  const top = Math.max(...scores);
  return scores.filter((score) => score === top).length === 1;
}

export const SABOTAGE_CHANCE = 0.18;

export function rollSabotage(random: () => number = Math.random): SabotageType | null {
  if (random() >= SABOTAGE_CHANCE) return null;
  return 'stick';
}

export const DUEL_LIVES = 5;

export function nextLives(current: number, outcome: 'win' | 'slow' | 'wrong') {
  if (outcome === 'win') return current;
  return Math.max(0, current - 1);
}

export function applySabotageScores(_type: SabotageType, attackerScore: number, victimScore: number) {
  return { attackerScore, victimScore: Math.max(0, victimScore - 5) };
}
