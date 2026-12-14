import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  GameSession,
  Player,
  PlayerAnswer,
  PowerUp,
  SessionPowerUp,
} from '../entities';
import { GameNotifier } from '../game/game-notifier';
import type {
  DuelView,
  GameMode,
  LeaderboardEntry,
  PlayView,
  PowerUpView,
  PublicPlayer,
  QuestionBreakdown,
  RankingEntry,
  ResultsView,
  RoomSnapshot,
  SessionPhase,
  YourSelection,
} from '../game/game.types';
import { getPowerUpScorer, isPowerUpType, QUESTION_CARDS, type PowerUpType } from '../powerups/power-up.registry';

const LETTERS = ['A', 'B', 'C', 'D'];

@Injectable()
export class GameStateService {
  constructor(
    @InjectRepository(GameSession) private readonly sessions: Repository<GameSession>,
    @InjectRepository(Player) private readonly players: Repository<Player>,
    @InjectRepository(PlayerAnswer) private readonly answers: Repository<PlayerAnswer>,
    @InjectRepository(SessionPowerUp) private readonly sessionPowerUps: Repository<SessionPowerUp>,
    @InjectRepository(PowerUp) private readonly powerUps: Repository<PowerUp>,
    private readonly notifier: GameNotifier,
  ) {}

  async requireSession(id: string) {
    const session = await this.sessions.findOne({ where: { id }, relations: { quiz: true } });
    if (!session) throw new NotFoundException('Game session not found.');
    return session;
  }

  emit(sessionId: string, event: string, payload: unknown) {
    this.notifier.emit(sessionId, event, payload);
  }

  async publish(sessionId: string, extraEvents: string[] = []) {
    const state = await this.buildPublicState(sessionId);
    this.notifier.emit(sessionId, 'room_updated', state);
    this.notifier.emit(sessionId, 'leaderboard_updated', { leaderboard: state.leaderboard });
    if (state.status === 'question' || state.status === 'reveal' || state.status === 'paused' || state.status === 'countdown' || state.status === 'pairing') {
      this.notifier.emit(sessionId, 'timer_updated', {
        remainingMs: state.remainingMs,
        status: state.status,
        serverNow: state.serverNow,
      });
    }
    for (const event of extraEvents) {
      this.notifier.emit(sessionId, event, state);
    }
    return state;
  }

  async buildPublicState(sessionId: string): Promise<RoomSnapshot> {
    return this.buildState(sessionId);
  }

  async buildPersonalState(sessionId: string, playerId: string): Promise<RoomSnapshot> {
    return this.buildState(sessionId, playerId);
  }

  private async buildState(sessionId: string, playerId?: string): Promise<RoomSnapshot> {
    const session = await this.requireSession(sessionId);
    const players = await this.players.find({ where: { sessionId }, order: { joinedAt: 'ASC' } });
    const answers = await this.answers
      .createQueryBuilder('answer')
      .innerJoin('answer.player', 'player')
      .where('player.sessionId = :sessionId', { sessionId })
      .getMany();
    const powerRows = await this.sessionPowerUps.find({
      where: { sessionId },
      relations: { powerUp: true },
    });
    const globalDouble = await this.powerUps.findOne({ where: { type: 'double_points' } });
    const snapshot = session.questionSnapshot ?? [];
    const status = session.status as SessionPhase;
    const current =
      session.currentQuestionIndex >= 0 && session.currentQuestionIndex < snapshot.length
        ? snapshot[session.currentQuestionIndex]
        : null;
    const showScores = status === 'finished';
    const showSecrets = status === 'reveal' || status === 'finished';
    const duelMode = session.mode === 'duel';
    const round = session.duelState?.round ?? 0;
    const leaderboard = this.leaderboard(players, answers, duelMode);
    const questionAnswers = current
      ? answers.filter((answer) => answer.questionId === current.id && (!duelMode || answer.roundIndex === round))
      : [];

    let yourSelection: YourSelection | null | undefined;
    if (playerId && current) {
      const mine = questionAnswers.find((answer) => answer.playerId === playerId);
      const me = players.find((player) => player.id === playerId);
      if (mine && me) {
        yourSelection = {
          answerId: mine.selectedAnswerId,
          isCorrect: mine.isCorrect,
          awardedPoints: mine.awardedPoints,
          appliedPowerUp: isPowerUpType(mine.appliedPowerUp ?? '') ? mine.appliedPowerUp as PowerUpType : null,
          oldScore: me.totalScore - mine.awardedPoints,
          newScore: me.totalScore,
        };
      } else {
        yourSelection = null;
      }
    }

    const state: RoomSnapshot = {
      sessionId: session.id,
      roomCode: session.roomCode,
      quizTitle: session.quiz.title,
      mode: duelMode ? 'duel' : 'classic',
      status,
      players: players.map((player) => ({
        ...this.toPublicPlayer(player),
        totalScore: showScores ? player.totalScore : 0,
      })),
      leaderboard: showScores ? leaderboard : [],
      question: current
        ? {
            id: current.id,
            index: session.currentQuestionIndex,
            count: snapshot.length,
            content: current.content,
            duration: current.duration,
            answers: [...current.answers]
              .sort((left, right) => left.position - right.position)
              .map((answer, index) => ({
                id: answer.id,
                content: answer.content,
                label: LETTERS[index] ?? '?',
              })),
            correctAnswerId: showSecrets ? current.answers.find((answer) => answer.isCorrect)?.id ?? null : null,
            explanation: showSecrets ? current.explanation : null,
          }
        : null,
      powerUp: current && !duelMode ? this.powerUpView(powerRows, current.id, globalDouble) : null,
      duel: duelMode ? this.duelView(session, players, questionAnswers) : null,
      answerStats: {
        totalPlayers: players.length,
        connectedPlayers: players.filter((player) => player.connectionStatus === 'online').length,
        answered: questionAnswers.length,
        correct: questionAnswers.filter((answer) => answer.isCorrect).length,
        incorrect: questionAnswers.filter((answer) => !answer.isCorrect).length,
      },
      results: status === 'finished' ? this.results(session, players, answers, powerRows) : null,
      play: this.playView(session.playState, players),
      remainingMs: this.remainingMs(session),
      serverNow: Date.now(),
    };
    if (playerId) {
      const me = players.find((player) => player.id === playerId);
      state.self = me
        ? { id: me.id, displayName: me.displayName, totalScore: me.totalScore, lives: me.lives }
        : null;
      state.yourSelection = yourSelection ?? null;
      const offer = session.duelState?.offers?.find((item) => item.playerId === playerId);
      state.sabotageOffer = offer?.type === 'stick' ? 'stick' : null;
    }
    return state;
  }

  private playView(play: GameSession['playState'], players: Player[]): PlayView | null {
    if (!play) return null;
    const names = new Map(players.map((player) => [player.id, player.displayName]));
    return {
      queue: play.queue.map((entry, index) => ({
        playerId: entry.playerId,
        displayName: names.get(entry.playerId) ?? 'Nhóm',
        status: entry.status,
        place: index + 1,
      })),
      activePlayerId: play.activePlayerId,
      activeName: play.activePlayerId ? names.get(play.activePlayerId) ?? null : null,
      answerEndsAt: play.answerEndsAt ?? null,
      pendingTarget: play.pendingTarget,
      winnerId: play.winnerId,
      card: play.card,
      cardName: play.card ? QUESTION_CARDS[play.card].name : null,
      lastResult: play.lastResult
        ? {
            ...play.lastResult,
            displayName: names.get(play.lastResult.playerId) ?? 'Nhóm',
            targetName: play.lastResult.targetId ? names.get(play.lastResult.targetId) ?? null : null,
          }
        : null,
    };
  }

  private powerUpView(
    rows: SessionPowerUp[],
    questionId: string,
    globalDouble: PowerUp | null,
  ): PowerUpView {
    const scorer = getPowerUpScorer('double_points');
    const row = rows.find((item) => item.questionId === questionId && item.powerUp?.type === 'double_points');
    const globallyEnabled = Boolean(row?.powerUp?.isActive ?? globalDouble?.isActive);
    return {
      type: 'double_points',
      name: scorer?.name ?? 'Double Points',
      description: scorer?.description ?? 'A correct answer sets the score to (current score + speed points) × 2.',
      assigned: Boolean(row),
      active: Boolean(row?.isActive && row.powerUp?.isActive),
      globallyEnabled,
    };
  }

  private duelView(session: GameSession, players: Player[], questionAnswers: PlayerAnswer[]): DuelView | null {
    const duel = session.duelState;
    if (!duel) return null;
    const names = new Map(players.map((player) => [player.id, player.displayName]));
    const lives = new Map(players.map((player) => [player.id, player.lives]));
    return {
      round: duel.round,
      reused: duel.round >= (session.questionSnapshot?.length ?? 0),
      byePlayerId: duel.byePlayerId,
      matches: duel.pairs.map(([playerAId, playerBId]) => {
        const rows = questionAnswers.filter((answer) => answer.playerId === playerAId || answer.playerId === playerBId);
        const winner = rows.find((answer) => answer.awardedPoints > 0);
        return {
          playerAId,
          playerAName: names.get(playerAId) ?? 'Player',
          playerALives: lives.get(playerAId) ?? 5,
          playerBId,
          playerBName: names.get(playerBId) ?? 'Player',
          playerBLives: lives.get(playerBId) ?? 5,
          winnerId: winner?.playerId ?? null,
          status: winner ? 'won' : rows.length >= 2 ? 'draw' : 'open',
        };
      }),
    };
  }

  private leaderboard(players: Player[], answers: PlayerAnswer[], duelMode = false): LeaderboardEntry[] {
    const ranked = [...players].sort((left, right) => this.comparePlayers(left, right, answers));
    return ranked.map((player, index) => ({
      rank: index + 1,
      playerId: player.id,
      displayName: player.displayName,
      score: player.totalScore,
      correctCount: answers.filter((answer) => answer.playerId === player.id && (duelMode ? answer.awardedPoints > 0 : answer.isCorrect)).length,
      totalResponseTimeMs: this.correctResponseTime(player.id, answers),
    }));
  }

  private results(
    session: GameSession,
    players: Player[],
    answers: PlayerAnswer[],
    powerRows: SessionPowerUp[],
  ): ResultsView {
    const questions = session.questionSnapshot ?? [];
    const duelMode = session.mode === 'duel';
    const rounds = duelMode ? (session.duelState?.round ?? 0) + 1 : questions.length;
    const ranked = [...players].sort((left, right) => this.comparePlayers(left, right, answers));
    const rankings: RankingEntry[] = ranked.map((player, index) => {
      const mine = answers.filter((answer) => answer.playerId === player.id);
      const correctCount = duelMode
        ? mine.filter((answer) => answer.awardedPoints > 0).length
        : mine.filter((answer) => answer.isCorrect).length;
      const incorrectCount = mine.filter((answer) => !answer.isCorrect).length;
      const missedCount = Math.max(0, rounds - mine.length);
      const accuracy = rounds ? Math.round((correctCount / rounds) * 1000) / 10 : 0;
      return {
        rank: index + 1,
        playerId: player.id,
        displayName: player.displayName,
        score: player.totalScore,
        correctCount,
        incorrectCount,
        missedCount,
        accuracy,
        totalResponseTimeMs: mine.reduce((sum, answer) => sum + answer.responseTime, 0),
      };
    });
    const breakdown: QuestionBreakdown[] = questions.map((question, index) => {
      const rows = answers.filter((answer) => answer.questionId === question.id);
      const correct = question.answers.find((answer) => answer.isCorrect);
      return {
        id: question.id,
        index,
        content: question.content,
        correctAnswer: correct ? `${LETTERS[correct.position] ?? ''}. ${correct.content}` : '',
        correctCount: rows.filter((answer) => answer.isCorrect).length,
        incorrectCount: rows.filter((answer) => !answer.isCorrect).length,
        missedCount: Math.max(0, players.length - rows.length),
        doublePoints: powerRows.some((row) => row.questionId === question.id && row.powerUp?.type === 'double_points'),
      };
    });
    return {
      mode: (session.mode === 'duel' ? 'duel' : 'classic') as GameMode,
      rankings,
      questions: breakdown,
      finishedAt: session.endedAt ? session.endedAt.toISOString() : null,
    };
  }

  async isFrontRunner(sessionId: string, playerId: string) {
    const players = await this.players.find({ where: { sessionId } });
    if (players.length === 0) return false;
    const answers = await this.answers.find({ where: players.map((player) => ({ playerId: player.id })) });
    const ranked = [...players].sort((left, right) => this.comparePlayers(this.withPending(left, answers), this.withPending(right, answers), answers));
    return ranked[0]?.id === playerId;
  }

  private withPending(player: Player, answers: PlayerAnswer[]) {
    const pending = answers
      .filter((answer) => answer.playerId === player.id && answer.scoreApplied === false)
      .reduce((sum, answer) => sum + answer.awardedPoints, 0);
    return { ...player, totalScore: player.totalScore + pending };
  }

  private comparePlayers(left: Player, right: Player, answers: PlayerAnswer[]) {
    if (right.totalScore !== left.totalScore) return right.totalScore - left.totalScore;
    const timeDelta = this.correctResponseTime(left.id, answers) - this.correctResponseTime(right.id, answers);
    if (timeDelta !== 0) return timeDelta;
    return left.joinedAt.getTime() - right.joinedAt.getTime();
  }

  private correctResponseTime(playerId: string, answers: PlayerAnswer[]) {
    return answers
      .filter((answer) => answer.playerId === playerId && answer.isCorrect)
      .reduce((sum, answer) => sum + answer.responseTime, 0);
  }

  private remainingMs(session: GameSession) {
    const now = Date.now();
    if (session.status === 'paused') return Math.max(0, session.pausedRemainingMs ?? 0);
    if (session.status === 'question' && session.playState?.answerEndsAt) {
      return Math.max(0, session.playState.answerEndsAt - now);
    }
    if ((session.status === 'question' || session.status === 'countdown' || session.status === 'pairing') && session.questionEndsAt) {
      return Math.max(0, session.questionEndsAt.getTime() - now);
    }
    if (session.status === 'reveal' && session.revealEndsAt) {
      return Math.max(0, session.revealEndsAt.getTime() - now);
    }
    return 0;
  }

  toPublicPlayer(player: Player): PublicPlayer {
    return {
      id: player.id,
      displayName: player.displayName,
      totalScore: player.totalScore,
      lives: player.lives,
      connectionStatus: player.connectionStatus === 'online' ? 'online' : 'offline',
      joinedAt: player.joinedAt.toISOString(),
    };
  }
}
