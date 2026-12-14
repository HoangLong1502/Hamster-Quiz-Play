export type SessionPhase = 'lobby' | 'countdown' | 'question' | 'reveal' | 'pairing' | 'paused' | 'finished';

export type GameMode = 'classic' | 'duel';

export type SabotageType = 'swap' | 'stick';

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
  type: 'double_points';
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

export interface ResultsView {
  mode?: GameMode;
  rankings: RankingEntry[];
  questions: QuestionBreakdown[];
  finishedAt: string | null;
}

export interface YourSelection {
  answerId: string;
  isCorrect: boolean;
  awardedPoints: number;
  appliedPowerUp: 'double_points' | null;
  oldScore: number;
  newScore: number;
}

export type QuestionCard = 'double_points' | 'attack' | 'steal';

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
  self?: { id: string; displayName: string; totalScore: number; lives?: number } | null;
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
  appliedPowerUp: 'double_points' | null;
  responseTime: number;
  duelOutcome?: 'win' | 'slow' | 'wrong';
  lives?: number;
  powerOffer?: SabotageType | null;
  sabotage?: { type: SabotageType; sourceName: string }[] | null;
}

export interface SabotageHit {
  id: string;
  targetId: string;
  sourceId: string;
  sourceName: string;
  type: SabotageType;
  targetScore: number;
  sourceScore: number;
}

export interface QuizAnswer {
  id?: string;
  content: string;
  isCorrect: boolean;
  position?: number;
  label?: string;
}

export interface QuizQuestion {
  id: string;
  content: string;
  duration: number;
  explanation: string | null;
  order: number;
  answers: QuizAnswer[];
  powerUp: { type: 'double_points' | 'attack' | 'steal'; name: string; enabled: boolean; globallyEnabled: boolean; status: string } | null;
}

export interface QuizDetail {
  id: string;
  title: string;
  description: string;
  status: string;
  questionCount: number;
  questions: QuizQuestion[];
  specialRules: { questionId: string; questionNumber: number; specialFunction: string; status: string }[];
  powerUps: { type: string; name: string; description: string; isActive: boolean; formula: string | null }[];
}

export interface SessionDetail {
  id: string;
  roomCode: string;
  status: string;
  mode: GameMode;
  quiz: { id: string; title: string; description: string };
  joinUrl: string | null;
  publicUrlError: string | null;
  playerCount: number;
  players: PublicPlayer[];
  createdAt: string;
  startedAt: string | null;
  endedAt: string | null;
}
