import type { PowerUpType } from '../powerups/power-up.registry';

export type SessionPhase = 'lobby' | 'countdown' | 'question' | 'reveal' | 'pairing' | 'paused' | 'finished';

export type GameMode = 'classic' | 'duel';

export type SabotageType = 'swap' | 'stick';

export interface DuelOffer {
  playerId: string;
  type: SabotageType;
}

export interface DuelStrike {
  id: string;
  type: SabotageType;
  sourceId: string;
  sourceName: string;
  targetId: string;
}

export interface DuelState {
  round: number;
  pairs: [string, string][];
  byePlayerId: string | null;
  openedAt: string;
  offers?: DuelOffer[];
  strikes?: DuelStrike[];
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
  lives: number;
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
  playerALives: number;
  playerBId: string;
  playerBName: string;
  playerBLives: number;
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

export type QuestionCard = 'double_points' | 'attack' | 'steal';

export interface PlayState {
  queue: { playerId: string; status: 'waiting' | 'active' | 'wrong' | 'correct'; buzzedAt: number }[];
  activePlayerId: string | null;
  answerEndsAt: number | null;
  pendingTarget: boolean;
  winnerId: string | null;
  card: QuestionCard | null;
  lastResult: {
    playerId: string;
    isCorrect: boolean;
    awardedPoints: number;
    targetId: string | null;
    taken: number;
    timedOut?: boolean;
  } | null;
}

export interface QueueEntryView {
  playerId: string;
  displayName: string;
  status: 'waiting' | 'active' | 'wrong' | 'correct';
  place: number;
}

export interface PlayView {
  queue: QueueEntryView[];
  activePlayerId: string | null;
  activeName: string | null;
  answerEndsAt: number | null;
  pendingTarget: boolean;
  winnerId: string | null;
  card: QuestionCard | null;
  cardName: string | null;
  lastResult: {
    playerId: string;
    displayName: string;
    isCorrect: boolean;
    awardedPoints: number;
    targetId: string | null;
    targetName: string | null;
    taken: number;
    timedOut?: boolean;
  } | null;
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
  self?: { id: string; displayName: string; totalScore: number; lives: number } | null;
  yourSelection?: YourSelection | null;
  sabotageOffer?: SabotageType | null;
  play: PlayView | null;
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
  lives?: number;
  powerOffer?: SabotageType | null;
  sabotage?: { type: SabotageType; sourceName: string }[] | null;
}
