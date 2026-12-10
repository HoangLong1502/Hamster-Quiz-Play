import type { PowerUpType } from '../powerups/power-up.registry';

export type SessionPhase = 'lobby' | 'countdown' | 'question' | 'reveal' | 'paused' | 'finished';

export type GameMode = 'classic' | 'duel';

export interface DuelState {
  round: number;
  pairs: [string, string][];
  byePlayerId: string | null;
  openedAt: string;
}

export interface LiveAnswer {
  id: string;
  content: string;
  isCorrect: boolean;
  position: number;
}

export interface LiveQuestion {
  id: string;
  content: string;
  duration: number;
  explanation: string | null;
  order: number;
  answers: LiveAnswer[];
}

export interface PublicPlayer {
  id: string;
  displayName: string;
  totalScore: number;
  connectionStatus: 'online' | 'offline';
  joinedAt: string;
}

export interface LeaderboardEntry {
  rank: number;
  playerId: string;
  displayName: string;
  score: number;
  correctCount: number;
  totalResponseTimeMs: number;
}

export interface AnswerView {
  id: string;
  content: string;
  label: string;
}

export interface QuestionView {
  id: string;
  index: number;
  count: number;
  content: string;
  duration: number;
  answers: AnswerView[];
  correctAnswerId: string | null;
  explanation: string | null;
}

export interface PowerUpView {
  type: PowerUpType;
  name: string;
  description: string;
  assigned: boolean;
  active: boolean;
  globallyEnabled: boolean;
}

export interface AnswerStats {
  totalPlayers: number;
  connectedPlayers: number;
  answered: number;
  correct: number;
  incorrect: number;
}

export interface RankingEntry extends LeaderboardEntry {
  incorrectCount: number;
  missedCount: number;
  accuracy: number;
}

export interface QuestionBreakdown {
  id: string;
  index: number;
  content: string;
  correctAnswer: string;
  correctCount: number;
  incorrectCount: number;
  missedCount: number;
  doublePoints: boolean;
}

export interface DuelMatchView {
  playerAId: string;
  playerAName: string;
  playerBId: string;
  playerBName: string;
  winnerId: string | null;
  status: 'open' | 'won' | 'draw';
}

export interface DuelView {
  round: number;
  reused: boolean;
  byePlayerId: string | null;
  matches: DuelMatchView[];
}

export interface ResultsView {
  mode: GameMode;
  rankings: RankingEntry[];
  questions: QuestionBreakdown[];
  finishedAt: string | null;
}

export interface YourSelection {
  answerId: string;
  isCorrect: boolean;
  awardedPoints: number;
  appliedPowerUp: PowerUpType | null;
  oldScore: number;
  newScore: number;
}

export interface RoomSnapshot {
  sessionId: string;
  roomCode: string;
  quizTitle: string;
  mode: GameMode;
  status: SessionPhase;
  duel: DuelView | null;
  players: PublicPlayer[];
  leaderboard: LeaderboardEntry[];
  question: QuestionView | null;
  powerUp: PowerUpView | null;
  answerStats: AnswerStats;
  results: ResultsView | null;
  remainingMs: number;
  serverNow: number;
  self?: { id: string; displayName: string; totalScore: number } | null;
  yourSelection?: YourSelection | null;
}

export interface AnswerResult {
  questionId: string;
  selectedAnswerId: string;
  isCorrect: boolean;
  basePoints: number;
  multiplier: number;
  awardedPoints: number;
  oldScore: number;
  newScore: number;
  appliedPowerUp: PowerUpType | null;
  responseTime: number;
  duelOutcome?: 'win' | 'slow' | 'wrong';
}
