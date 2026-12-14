import { randomUUID } from 'crypto';
import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import {
  GameSession,
  Player,
  PlayerAnswer,
  Question,
  SessionPowerUp,
} from '../entities';
import type { AnswerResult, DuelState, DuelStrike, LiveQuestion, PlayState, QuestionCard, SabotageType } from './game.types';
import { applySabotageScores, hasSoleLeader, nextLives, pairRound, rollSabotage } from './duel';
import { AppEvents } from './app-events';
import { calculateScore, isPowerUpType, speedPoints, type PowerUpType } from '../powerups/power-up.registry';
import { GameStateService } from '../session/game-state.service';

const REVEAL_MS = 2500;
const ANSWER_MS = 10_000;
const CORRECT_POINTS = 5;
const CARD_POINTS = 5;
const PAIRING_MS = 7000;
const START_COUNTDOWN_MS = 5000;

@Injectable()
export class GameFlowService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(GameFlowService.name);
  private readonly tails = new Map<string, Promise<unknown>>();
  private readonly timers = new Map<string, { timeout?: NodeJS.Timeout; tick?: NodeJS.Timeout }>();
  private readonly generations = new Map<string, number>();
  private recovered = false;

  constructor(
    @InjectRepository(GameSession) private readonly sessions: Repository<GameSession>,
    @InjectRepository(Player) private readonly players: Repository<Player>,
    @InjectRepository(PlayerAnswer) private readonly playerAnswers: Repository<PlayerAnswer>,
    @InjectRepository(Question) private readonly questions: Repository<Question>,
    @InjectRepository(SessionPowerUp) private readonly sessionPowerUps: Repository<SessionPowerUp>,
    private readonly dataSource: DataSource,
    private readonly state: GameStateService,
    private readonly events: AppEvents,
  ) {}

  onModuleInit() {
    this.events.on('powerup.global.changed', this.onGlobalPowerUp);
  }

  onModuleDestroy() {
    this.events.off('powerup.global.changed', this.onGlobalPowerUp);
    for (const sessionId of this.timers.keys()) this.clearTimers(sessionId);
  }

  async recover() {
    if (this.recovered) return;
    this.recovered = true;
    const live = await this.sessions.find({
      where: [{ status: 'question' }, { status: 'reveal' }, { status: 'countdown' }, { status: 'pairing' }],
    });
    for (const session of live) {
      await this.withLock(session.id, async () => {
        const fresh = await this.sessions.findOne({ where: { id: session.id } });
        if (!fresh) return;
        if (fresh.status === 'countdown') {
          const remaining = fresh.questionEndsAt ? fresh.questionEndsAt.getTime() - Date.now() : 0;
          if (remaining <= 0) await this.beginFirstQuestion(fresh.id);
          else this.armCountdown(fresh.id, remaining);
        } else if (fresh.status === 'question' || fresh.status === 'paused' || fresh.status === 'pairing') {
          this.clearTimers(fresh.id);
          if (fresh.status !== 'question') {
            fresh.status = 'question';
            fresh.questionEndsAt = null;
            await this.sessions.save(fresh);
          }
          if (!fresh.playState) {
            fresh.playState = emptyPlay(null);
            await this.sessions.save(fresh);
          }
          const ends = fresh.playState?.answerEndsAt ?? null;
          if (ends) {
            const left = ends - Date.now();
            if (left <= 0) await this.expireUnlocked(fresh.id);
            else this.armAnswer(fresh.id, left);
          }
          await this.state.publish(fresh.id);
        } else if (fresh.status === 'reveal') {
          const remaining = fresh.revealEndsAt ? fresh.revealEndsAt.getTime() - Date.now() : 0;
          if (remaining <= 0) await this.advanceUnlocked(fresh.id);
          else this.armReveal(fresh.id, remaining);
        } else if (fresh.status === 'pairing') {
          const remaining = fresh.questionEndsAt ? fresh.questionEndsAt.getTime() - Date.now() : 0;
          if (remaining <= 0) await this.openAnnouncedDuelUnlocked(fresh.id);
          else this.armPairing(fresh.id, remaining);
        }
      });
    }
  }

  start(sessionId: string) {
    return this.withLock(sessionId, () => this.startUnlocked(sessionId));
  }

  pause(sessionId: string) {
    return this.withLock(sessionId, () => this.pauseUnlocked(sessionId));
  }

  resume(sessionId: string) {
    return this.withLock(sessionId, () => this.resumeUnlocked(sessionId));
  }

  skip(sessionId: string) {
    return this.withLock(sessionId, () => this.skipUnlocked(sessionId));
  }

  end(sessionId: string) {
    return this.withLock(sessionId, () => this.finishUnlocked(sessionId));
  }

  activatePowerUp(sessionId: string, active: boolean) {
    return this.withLock(sessionId, () => this.toggleUnlocked(sessionId, active));
  }

  submitAnswer(sessionId: string, playerId: string, questionId: string, answerId: string) {
    return this.withLock(sessionId, () => this.submitUnlocked(sessionId, playerId, questionId, answerId));
  }

  buzz(sessionId: string, playerId: string) {
    return this.withLock(sessionId, () => this.buzzUnlocked(sessionId, playerId));
  }

  callPlayer(sessionId: string, playerId?: string) {
    return this.withLock(sessionId, () => this.callUnlocked(sessionId, playerId));
  }

  judge(sessionId: string, answerId: string) {
    return this.withLock(sessionId, () => this.judgeUnlocked(sessionId, answerId));
  }

  playCard(sessionId: string, playerId: string, targetId: string) {
    return this.withLock(sessionId, () => this.cardUnlocked(sessionId, playerId, targetId));
  }

  private readonly onGlobalPowerUp = () => {
    void this.rebroadcastLive();
  };

  private async rebroadcastLive() {
    const live = await this.sessions.find({ where: [{ status: 'question' }, { status: 'paused' }, { status: 'reveal' }] });
    for (const session of live) {
      const state = await this.state.publish(session.id);
      if (state.question && state.powerUp) {
        this.state.emit(session.id, 'powerup_activated', {
          questionId: state.question.id,
          type: 'double_points',
          active: state.powerUp.active,
          name: 'Double Points',
        });
      }
    }
  }

  private async startUnlocked(sessionId: string) {
    const session = await this.sessions.findOne({ where: { id: sessionId }, relations: { quiz: true } });
    if (!session) return { ok: false, message: 'Game session not found.' };
    if (session.status !== 'lobby') return { ok: false, message: 'The game has already started.' };
    const questions = await this.questions.find({
      where: { quizId: session.quizId },
      relations: { answers: true, powerUps: { powerUp: true } },
      order: { order: 'ASC' },
    });
    if (questions.length === 0) return { ok: false, message: 'This quiz has no questions.' };
    session.mode = 'classic';
    const snapshot: LiveQuestion[] = questions
      .sort((a, b) => a.order - b.order)
      .map((question) => ({
        id: question.id,
        content: question.content,
        duration: question.duration,
        explanation: question.explanation,
        order: question.order,
        answers: [...question.answers]
          .sort((a, b) => a.position - b.position)
          .map((answer) => ({
            id: answer.id,
            content: answer.content,
            isCorrect: answer.isCorrect,
            position: answer.position,
          })),
      }));
    for (const question of snapshot) {
      const correct = question.answers.filter((answer) => answer.isCorrect).length;
      if (question.answers.length !== 4 || correct !== 1) {
        return { ok: false, message: 'Every question needs exactly four answers and one correct answer.' };
      }
    }
    await this.sessionPowerUps.delete({ sessionId });
    for (const question of questions) {
      for (const link of question.powerUps ?? []) {
        if (!link.powerUp || !isPowerUpType(link.powerUp.type)) continue;
        await this.sessionPowerUps.save(
          this.sessionPowerUps.create({
            sessionId,
            questionId: question.id,
            powerUpId: link.powerUpId,
            isActive: true,
            configuration: link.configuration ?? {},
            activatedAt: new Date(),
          }),
        );
      }
    }
    session.questionSnapshot = snapshot;
    session.currentQuestionIndex = -1;
    session.startedAt = new Date();
    session.endedAt = null;
    session.revealEndsAt = null;
    session.pausedRemainingMs = null;
    session.duelState = null;
    session.playState = emptyPlay(null);
    await this.sessions.save(session);
    await this.openUnlocked(sessionId, 0, ['game_started']);
    this.logger.log(`Session ${session.roomCode} started`);
    return { ok: true };
  }

  private async pauseUnlocked(sessionId: string) {
    const session = await this.sessions.findOne({ where: { id: sessionId } });
    if (session?.mode === 'duel') return { ok: false, message: '1v1 has no timer to pause.' };
    if (!session || session.status !== 'question' || !session.questionEndsAt) {
      return { ok: false, message: 'You can pause only while a question is open.' };
    }
    const remaining = Math.max(0, session.questionEndsAt.getTime() - Date.now());
    this.clearTimers(sessionId);
    session.status = 'paused';
    session.pausedRemainingMs = remaining;
    session.questionEndsAt = null;
    await this.sessions.save(session);
    await this.state.publish(sessionId);
    return { ok: true };
  }

  private async resumeUnlocked(sessionId: string) {
    const session = await this.sessions.findOne({ where: { id: sessionId } });
    if (!session || session.status !== 'paused') {
      return { ok: false, message: 'The game is not paused.' };
    }
    const remaining = session.pausedRemainingMs ?? 0;
    if (remaining <= 0) return this.closeUnlocked(sessionId);
    session.status = 'question';
    session.questionEndsAt = new Date(Date.now() + remaining);
    session.pausedRemainingMs = null;
    await this.sessions.save(session);
    this.armQuestion(sessionId, remaining);
    await this.state.publish(sessionId);
    return { ok: true };
  }

  private async skipUnlocked(sessionId: string) {
    const session = await this.sessions.findOne({ where: { id: sessionId } });
    if (!session) return { ok: false, message: 'Game session not found.' };
    if (session.status === 'countdown') {
      this.clearTimers(sessionId);
      await this.beginFirstQuestion(sessionId);
      return { ok: true };
    }
    if (session.status === 'question' || session.status === 'paused' || session.status === 'reveal') {
      this.clearTimers(sessionId);
      return this.nextQuestionUnlocked(sessionId);
    }
    if (session.status === 'pairing') {
      this.clearTimers(sessionId);
      await this.openAnnouncedDuelUnlocked(sessionId);
      return { ok: true };
    }
    return { ok: false, message: 'There is no question to skip.' };
  }

  private async toggleUnlocked(sessionId: string, active: boolean) {
    const session = await this.sessions.findOne({ where: { id: sessionId } });
    if (!session) return { ok: false, message: 'Game session not found.' };
    if (session.status !== 'question' && session.status !== 'paused') {
      return { ok: false, message: 'Power-ups can only change during the question answer window.' };
    }
    const snapshot = session.questionSnapshot ?? [];
    const current = snapshot[session.currentQuestionIndex];
    if (!current) return { ok: false, message: 'There is no active question.' };
    const row = await this.sessionPowerUps.findOne({
      where: { sessionId, questionId: current.id },
      relations: { powerUp: true },
    });
    if (!row || row.powerUp.type !== 'double_points') {
      return { ok: false, message: 'Double Points is not assigned to this question.' };
    }
    if (active && !row.powerUp.isActive) {
      return { ok: false, message: 'Enable Double Points in power-up settings first.' };
    }
    row.isActive = active;
    row.activatedAt = active ? new Date() : row.activatedAt;
    row.deactivatedAt = active ? null : new Date();
    await this.sessionPowerUps.save(row);
    await this.state.publish(sessionId);
    this.state.emit(sessionId, 'powerup_activated', {
      questionId: current.id,
      type: 'double_points',
      active: active && row.powerUp.isActive,
      name: 'Double Points',
    });
    return { ok: true };
  }

  private async submitUnlocked(sessionId: string, playerId: string, questionId: string, answerId: string) {
    const session = await this.sessions.findOne({ where: { id: sessionId } });
    if (session?.mode === 'duel') return this.submitDuelUnlocked(session, playerId, questionId, answerId);
    if (!session || session.status !== 'question' || !session.questionEndsAt) {
      return { ok: false, message: 'Answers are closed for this question.' };
    }
    if (Date.now() > session.questionEndsAt.getTime()) {
      return { ok: false, message: 'Time is up.' };
    }
    const snapshot = session.questionSnapshot ?? [];
    const current = snapshot[session.currentQuestionIndex];
    if (!current || current.id !== questionId) {
      return { ok: false, message: 'That question is not active.' };
    }
    const selected = current.answers.find((answer) => answer.id === answerId);
    if (!selected) return { ok: false, message: 'That answer is not part of this question.' };
    const lastQuestion = session.currentQuestionIndex === snapshot.length - 1;
    if (lastQuestion && selected.isCorrect && (await this.state.isFrontRunner(sessionId, playerId))) {
      return { ok: false, dodge: true };
    }
    const player = await this.players.findOne({ where: { id: playerId, sessionId } });
    if (!player) return { ok: false, message: 'Player not found in this room.' };
    const duplicate = await this.playerAnswers.findOne({ where: { playerId, questionId } });
    if (duplicate) return { ok: false, message: 'You already answered this question.' };

    const activePowerUps = await this.activePowerUps(sessionId, questionId);
    const durationMs = current.duration * 1000;
    const remaining = Math.max(0, session.questionEndsAt.getTime() - Date.now());
    const responseTime = Math.max(0, Math.min(durationMs, durationMs - remaining));

    try {
      const result = await this.dataSource.transaction(async (manager) => {
        const fresh = await manager.findOne(Player, { where: { id: playerId, sessionId } });
        const existing = await manager.findOne(PlayerAnswer, { where: { playerId, questionId } });
        if (!fresh || existing) {
          throw new Error('You already answered this question.');
        }
        const oldScore = fresh.totalScore;
        const earned = selected.isCorrect ? speedPoints(remaining, durationMs) : 0;
        const scored = calculateScore({
          currentScore: oldScore,
          isCorrect: selected.isCorrect,
          basePoints: earned,
          activePowerUps,
        });
        await manager.save(
          manager.create(PlayerAnswer, {
            playerId,
            questionId,
            selectedAnswerId: selected.id,
            isCorrect: selected.isCorrect,
            basePoints: scored.basePoints,
            multiplier: scored.multiplier,
            awardedPoints: scored.awardedPoints,
            scoreApplied: false,
            appliedPowerUp: scored.appliedPowerUp,
            responseTime,
            roundIndex: 0,
          }),
        );
        const payload: AnswerResult = {
          questionId,
          selectedAnswerId: selected.id,
          isCorrect: selected.isCorrect,
          basePoints: scored.basePoints,
          multiplier: scored.multiplier,
          awardedPoints: scored.awardedPoints,
          oldScore,
          newScore: scored.newScore,
          appliedPowerUp: scored.appliedPowerUp,
          responseTime,
        };
        return payload;
      });
      const notices = await this.landStrikes(sessionId, playerId, questionId);
      if (notices.length > 0) {
        result.sabotage = notices.map((notice) => ({ type: notice.type, sourceName: notice.sourceName }));
        result.newScore = notices[notices.length - 1].targetScore;
      }
      result.powerOffer = await this.grantSabotageOffer(sessionId, playerId, result.isCorrect);
      await this.state.publish(sessionId);
      if (await this.everyoneAnswered(sessionId, questionId)) {
        this.logger.log(`Everyone answered ${questionId}. Closing the question early.`);
        await this.closeUnlocked(sessionId);
      }
      this.logger.log(
        `Score ${player.displayName}: ${result.oldScore} -> ${result.newScore} (${result.appliedPowerUp ?? 'standard'})`,
      );
      return { ok: true, result };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not save that answer.';
      if (message.includes('already answered') || isUniqueViolation(error)) {
        return { ok: false, message: 'You already answered this question.' };
      }
      this.logger.error(error instanceof Error ? error.stack : error);
      return { ok: false, message: 'Could not save that answer.' };
    }
  }

  private async everyoneAnswered(sessionId: string, questionId: string) {
    const players = await this.players.find({ where: { sessionId } });
    if (players.length === 0) return false;
    const answers = await this.playerAnswers.find({ where: { questionId, roundIndex: 0 } });
    const inRoom = new Set(players.map((player) => player.id));
    const answered = new Set(answers.filter((row) => inRoom.has(row.playerId)).map((row) => row.playerId));
    return players.every((player) => answered.has(player.id));
  }

  private async openUnlocked(sessionId: string, index: number, events: string[]) {
    const session = await this.sessions.findOne({ where: { id: sessionId } });
    if (!session) return;
    const snapshot = session.questionSnapshot ?? [];
    const question = snapshot[index];
    if (!question) {
      await this.finishUnlocked(sessionId);
      return;
    }
    session.currentQuestionIndex = index;
    session.status = 'question';
    session.questionEndsAt = null;
    session.revealEndsAt = null;
    session.pausedRemainingMs = null;
    session.mode = 'classic';
    session.playState = emptyPlay(await this.cardFor(sessionId, question.id));
    this.clearTimers(sessionId);
    await this.sessions.save(session);
    await this.state.publish(sessionId, events);
  }

  private async closeUnlocked(sessionId: string) {
    const session = await this.sessions.findOne({ where: { id: sessionId } });
    if (!session || (session.status !== 'question' && session.status !== 'paused')) return { ok: true };
    await this.settleScores(session);
    session.status = 'reveal';
    session.revealEndsAt = new Date(Date.now() + REVEAL_MS);
    session.questionEndsAt = null;
    session.pausedRemainingMs = null;
    await this.sessions.save(session);
    this.armReveal(sessionId, REVEAL_MS);
    await this.state.publish(sessionId, ['question_changed']);
    return { ok: true };
  }

  private async advanceUnlocked(sessionId: string) {
    const session = await this.sessions.findOne({ where: { id: sessionId } });
    if (!session) return { ok: false, message: 'Game session not found.' };
    if (session.status !== 'reveal') return { ok: true };
    if (session.mode === 'duel') return this.advanceDuelUnlocked(sessionId);
    return this.nextQuestionUnlocked(sessionId);
  }

  private async nextQuestionUnlocked(sessionId: string) {
    const session = await this.sessions.findOne({ where: { id: sessionId } });
    if (!session) return { ok: false, message: 'Game session not found.' };
    const snapshot = session.questionSnapshot ?? [];
    const nextIndex = session.currentQuestionIndex + 1;
    if (nextIndex >= snapshot.length) return this.finishUnlocked(sessionId);
    await this.openUnlocked(sessionId, nextIndex, ['question_changed']);
    return { ok: true };
  }

  private async buzzUnlocked(sessionId: string, playerId: string) {
    const session = await this.sessions.findOne({ where: { id: sessionId } });
    if (!session || session.status !== 'question') return { ok: false, message: 'Chưa mở câu hỏi.' };
    const play = session.playState ?? emptyPlay(null);
    if (play.pendingTarget) return { ok: false, message: 'Đang chờ nhóm chọn thẻ.' };
    const player = await this.players.findOne({ where: { id: playerId, sessionId } });
    if (!player) return { ok: false, message: 'Bạn chưa ở trong phòng.' };
    if (play.queue.some((entry) => entry.playerId === playerId)) {
      return { ok: false, message: 'Bạn đã có trong hàng đợi.' };
    }
    play.queue = [...play.queue, { playerId, status: 'waiting', buzzedAt: Date.now() }];
    session.playState = { ...play };
    await this.sessions.save(session);
    await this.state.publish(sessionId);
    return { ok: true, place: play.queue.length };
  }

  private async callUnlocked(sessionId: string, playerId?: string) {
    const session = await this.sessions.findOne({ where: { id: sessionId } });
    if (!session || session.status !== 'question') return { ok: false, message: 'Chưa mở câu hỏi.' };
    const play = session.playState ?? emptyPlay(null);
    if (play.pendingTarget) return { ok: false, message: 'Đang chờ nhóm chọn thẻ.' };
    if (play.activePlayerId) return { ok: false, message: 'Đang có nhóm trả lời.' };
    const waiting = play.queue.filter((entry) => entry.status === 'waiting');
    const next = waiting[0];
    if (!next) return { ok: false, message: 'Hàng đợi đang trống.' };
    if (playerId && playerId !== next.playerId) {
      return { ok: false, message: 'Hãy cho nhóm bấm trước trả lời.' };
    }
    play.queue = play.queue.map((entry) =>
      entry.playerId === next.playerId ? { ...entry, status: 'active' as const } : entry,
    );
    play.activePlayerId = next.playerId;
    play.answerEndsAt = Date.now() + ANSWER_MS;
    session.playState = { ...play };
    await this.sessions.save(session);
    this.armAnswer(sessionId, ANSWER_MS);
    await this.state.publish(sessionId);
    return { ok: true };
  }

  private async judgeUnlocked(sessionId: string, answerId: string) {
    const session = await this.sessions.findOne({ where: { id: sessionId } });
    if (!session || session.status !== 'question') return { ok: false, message: 'Chưa mở câu hỏi.' };
    const play = session.playState;
    if (!play?.activePlayerId) return { ok: false, message: 'Hãy xác nhận nhóm trong hàng đợi trước.' };
    const snapshot = session.questionSnapshot ?? [];
    const current = snapshot[session.currentQuestionIndex];
    if (!current) return { ok: false, message: 'Không có câu hỏi.' };
    const selected = current.answers.find((answer) => answer.id === answerId);
    if (!selected) return { ok: false, message: 'Đáp án không thuộc câu này.' };
    const player = await this.players.findOne({ where: { id: play.activePlayerId, sessionId } });
    if (!player) return { ok: false, message: 'Không thấy nhóm này.' };
    const existing = await this.playerAnswers.findOne({
      where: { playerId: player.id, questionId: current.id, roundIndex: 0 },
    });
    if (existing) return { ok: false, message: 'Nhóm này đã được chấm.' };

    if (!selected.isCorrect) {
      await this.playerAnswers.save(
        this.playerAnswers.create({
          playerId: player.id,
          questionId: current.id,
          roundIndex: 0,
          selectedAnswerId: selected.id,
          isCorrect: false,
          basePoints: 0,
          multiplier: 1,
          awardedPoints: 0,
          scoreApplied: true,
          appliedPowerUp: null,
          responseTime: 0,
        }),
      );
      play.queue = play.queue.map((entry) =>
        entry.playerId === player.id ? { ...entry, status: 'wrong' as const } : entry,
      );
      play.activePlayerId = null;
      play.answerEndsAt = null;
      play.lastResult = { playerId: player.id, isCorrect: false, awardedPoints: 0, targetId: null, taken: 0, timedOut: false };
      session.playState = { ...play };
      this.clearTimers(sessionId);
      await this.sessions.save(session);
      await this.state.publish(sessionId);
      return { ok: true, correct: false };
    }

    const awarded = play.card === 'double_points' ? CORRECT_POINTS * 2 : CORRECT_POINTS;
    player.totalScore += awarded;
    await this.players.save(player);
    await this.playerAnswers.save(
      this.playerAnswers.create({
        playerId: player.id,
        questionId: current.id,
        roundIndex: 0,
        selectedAnswerId: selected.id,
        isCorrect: true,
        basePoints: CORRECT_POINTS,
        multiplier: play.card === 'double_points' ? 2 : 1,
        awardedPoints: awarded,
        scoreApplied: true,
        appliedPowerUp: play.card === 'double_points' ? 'double_points' : null,
        responseTime: 0,
      }),
    );
    this.state.emit(sessionId, 'score_updated', { playerId: player.id, totalScore: player.totalScore, questionId: current.id });
    play.queue = play.queue.map((entry) =>
      entry.playerId === player.id ? { ...entry, status: 'correct' as const } : entry,
    );
    play.activePlayerId = null;
    play.answerEndsAt = null;
    play.winnerId = player.id;
    this.clearTimers(sessionId);
    play.lastResult = { playerId: player.id, isCorrect: true, awardedPoints: awarded, targetId: null, taken: 0 };
    const others = await this.players.count({ where: { sessionId } });
    const needsTarget = (play.card === 'attack' || play.card === 'steal') && others > 1;
    play.pendingTarget = needsTarget;
    session.playState = { ...play };
    await this.sessions.save(session);
    await this.state.publish(sessionId);
    this.logger.log(`Score ${player.displayName}: +${awarded} (${play.card ?? 'standard'})`);
    if (!needsTarget) await this.holdThenNext(sessionId);
    return { ok: true, correct: true, awardedPoints: awarded };
  }

  private async cardUnlocked(sessionId: string, playerId: string, targetId: string) {
    const session = await this.sessions.findOne({ where: { id: sessionId } });
    if (!session || session.status !== 'question') return { ok: false, message: 'Không còn chọn thẻ.' };
    const play = session.playState;
    if (!play?.pendingTarget || play.winnerId !== playerId) return { ok: false, message: 'Chưa tới lượt chọn thẻ.' };
    if (!targetId || targetId === playerId) return { ok: false, message: 'Chọn một nhóm khác.' };
    if (play.card !== 'attack' && play.card !== 'steal') return { ok: false, message: 'Câu này không có thẻ.' };
    const winner = await this.players.findOne({ where: { id: playerId, sessionId } });
    const target = await this.players.findOne({ where: { id: targetId, sessionId } });
    if (!winner || !target) return { ok: false, message: 'Không thấy nhóm được chọn.' };
    const taken = Math.min(CARD_POINTS, target.totalScore);
    target.totalScore -= taken;
    if (play.card === 'steal') winner.totalScore += taken;
    await this.players.save([winner, target]);
    const snapshot = session.questionSnapshot ?? [];
    const current = snapshot[session.currentQuestionIndex];
    this.state.emit(sessionId, 'score_updated', { playerId: winner.id, totalScore: winner.totalScore, questionId: current?.id });
    this.state.emit(sessionId, 'score_updated', { playerId: target.id, totalScore: target.totalScore, questionId: current?.id });
    play.pendingTarget = false;
    play.lastResult = play.lastResult
      ? { ...play.lastResult, targetId: target.id, taken }
      : { playerId, isCorrect: true, awardedPoints: CORRECT_POINTS, targetId: target.id, taken };
    session.playState = { ...play };
    await this.sessions.save(session);
    await this.state.publish(sessionId);
    await this.holdThenNext(sessionId);
    return { ok: true, taken };
  }

  private armAnswer(sessionId: string, delay: number) {
    this.schedule(sessionId, delay, () => {
      void this.withLock(sessionId, () => this.expireUnlocked(sessionId));
    });
  }

  private async expireUnlocked(sessionId: string) {
    const session = await this.sessions.findOne({ where: { id: sessionId } });
    if (!session || session.status !== 'question') return;
    const play = session.playState;
    if (!play?.activePlayerId || !play.answerEndsAt) return;
    if (play.answerEndsAt - Date.now() > 300) return;
    const playerId = play.activePlayerId;
    play.queue = play.queue.map((entry) =>
      entry.playerId === playerId ? { ...entry, status: 'wrong' as const } : entry,
    );
    play.activePlayerId = null;
    play.answerEndsAt = null;
    play.lastResult = { playerId, isCorrect: false, awardedPoints: 0, targetId: null, taken: 0, timedOut: true };
    session.playState = { ...play };
    await this.sessions.save(session);
    await this.state.publish(sessionId);
  }

  private async holdThenNext(sessionId: string) {
    const session = await this.sessions.findOne({ where: { id: sessionId } });
    if (!session || session.status !== 'question') return;
    session.status = 'reveal';
    session.revealEndsAt = new Date(Date.now() + REVEAL_MS);
    session.questionEndsAt = null;
    await this.sessions.save(session);
    this.armReveal(sessionId, REVEAL_MS);
    await this.state.publish(sessionId);
  }

  private async cardFor(sessionId: string, questionId: string): Promise<QuestionCard | null> {
    const types = await this.activePowerUps(sessionId, questionId);
    const card = types.find((type): type is QuestionCard => type === 'double_points' || type === 'attack' || type === 'steal');
    return card ?? null;
  }

  private async finishUnlocked(sessionId: string) {
    const session = await this.sessions.findOne({ where: { id: sessionId } });
    if (!session) return { ok: false, message: 'Game session not found.' };
    if (session.status === 'finished') return { ok: true };
    if (session.status === 'question' || session.status === 'paused') await this.settleScores(session);
    this.clearTimers(sessionId);
    session.status = 'finished';
    session.endedAt = new Date();
    session.questionEndsAt = null;
    session.revealEndsAt = null;
    session.pausedRemainingMs = null;
    await this.sessions.save(session);
    await this.state.publish(sessionId, ['game_finished']);
    return { ok: true };
  }

  private async activePowerUps(sessionId: string, questionId: string): Promise<PowerUpType[]> {
    const rows = await this.sessionPowerUps.find({
      where: { sessionId, questionId, isActive: true },
      relations: { powerUp: true },
    });
    return rows
      .filter((row) => row.isActive && row.powerUp && isPowerUpType(row.powerUp.type))
      .map((row) => row.powerUp.type as PowerUpType);
  }

  private armCountdown(sessionId: string, delay: number) {
    this.schedule(sessionId, delay, () => {
      void this.withLock(sessionId, () => this.beginFirstQuestion(sessionId));
    });
    this.startTicks(sessionId);
  }

  private async beginFirstQuestion(sessionId: string) {
    const session = await this.sessions.findOne({ where: { id: sessionId } });
    if (!session || session.status !== 'countdown') return;
    if (session.mode === 'duel') await this.announceDuelUnlocked(sessionId, 0);
    else await this.openUnlocked(sessionId, 0, ['question_changed']);
  }

  private async announceDuelUnlocked(sessionId: string, round: number) {
    const session = await this.sessions.findOne({ where: { id: sessionId } });
    if (!session) return;
    const snapshot = session.questionSnapshot ?? [];
    if (snapshot.length === 0) {
      await this.finishUnlocked(sessionId);
      return;
    }
    const players = await this.players.find({ where: { sessionId } });
    if (players.length < 2) {
      await this.finishUnlocked(sessionId);
      return;
    }
    const { pairs, bye } = pairRound(players.map((player) => player.id), round);
    session.currentQuestionIndex = round % snapshot.length;
    session.status = 'pairing';
    session.questionEndsAt = new Date(Date.now() + PAIRING_MS);
    session.revealEndsAt = null;
    session.pausedRemainingMs = null;
    session.duelState = {
      round,
      pairs,
      byePlayerId: bye && bye !== '__bye__' ? bye : null,
      openedAt: '',
      offers: [],
      strikes: [],
    };
    await this.sessions.save(session);
    this.armPairing(sessionId, PAIRING_MS);
    await this.state.publish(sessionId, ['question_changed']);
  }

  private async openAnnouncedDuelUnlocked(sessionId: string) {
    const session = await this.sessions.findOne({ where: { id: sessionId } });
    if (!session || session.status !== 'pairing' || !session.duelState) return;
    session.status = 'question';
    session.questionEndsAt = null;
    session.revealEndsAt = null;
    session.duelState = { ...session.duelState, openedAt: new Date().toISOString() };
    await this.sessions.save(session);
    await this.state.publish(sessionId, ['question_changed']);
  }

  private async advanceDuelUnlocked(sessionId: string) {
    const session = await this.sessions.findOne({ where: { id: sessionId } });
    if (!session?.duelState) return this.finishUnlocked(sessionId);
    const snapshot = session.questionSnapshot ?? [];
    const played = session.duelState.round + 1;
    const players = await this.players.find({ where: { sessionId } });
    if (players.length < 2) return this.finishUnlocked(sessionId);
    const sole = hasSoleLeader(players.map((player) => player.totalScore));
    if (played >= snapshot.length && sole) return this.finishUnlocked(sessionId);
    await this.announceDuelUnlocked(sessionId, played);
    return { ok: true };
  }

  private async submitDuelUnlocked(session: GameSession, playerId: string, questionId: string, answerId: string) {
    if (session.status !== 'question' || !session.duelState) {
      return { ok: false, message: 'Answers are closed for this question.' };
    }
    const snapshot = session.questionSnapshot ?? [];
    const current = snapshot[session.currentQuestionIndex];
    if (!current || current.id !== questionId) return { ok: false, message: 'That question is not active.' };
    const selected = current.answers.find((answer) => answer.id === answerId);
    if (!selected) return { ok: false, message: 'That answer is not part of this question.' };
    const duel = session.duelState;
    const pair = duel.pairs.find((ids) => ids[0] === playerId || ids[1] === playerId);
    if (!pair) return { ok: false, message: "You're sitting this round." };
    const opponentId = pair[0] === playerId ? pair[1] : pair[0];
    const player = await this.players.findOne({ where: { id: playerId, sessionId: session.id } });
    if (!player) return { ok: false, message: 'Player not found in this room.' };
    const openedAt = Date.parse(duel.openedAt);
    const responseTime = Math.max(0, Date.now() - (Number.isFinite(openedAt) ? openedAt : Date.now()));
    try {
      const result = await this.dataSource.transaction(async (manager) => {
        const fresh = await manager.findOne(Player, { where: { id: playerId, sessionId: session.id } });
        const existing = await manager.findOne(PlayerAnswer, { where: { playerId, questionId, roundIndex: duel.round } });
        if (!fresh || existing) throw new Error('You already answered this question.');
        const opponentWin = await manager.findOne(PlayerAnswer, {
          where: { playerId: opponentId, questionId, roundIndex: duel.round, awardedPoints: 1 },
        });
        const win = selected.isCorrect && !opponentWin;
        const duelOutcome = win ? 'win' : selected.isCorrect ? 'slow' : 'wrong';
        const oldScore = fresh.totalScore;
        fresh.lives = nextLives(fresh.lives, duelOutcome);
        await manager.save(fresh);
        await manager.save(
          manager.create(PlayerAnswer, {
            playerId,
            questionId,
            roundIndex: duel.round,
            selectedAnswerId: selected.id,
            isCorrect: selected.isCorrect,
            basePoints: win ? 1 : 0,
            multiplier: 1,
            awardedPoints: win ? 1 : 0,
            scoreApplied: false,
            appliedPowerUp: null,
            responseTime,
          }),
        );
        const payload: AnswerResult = {
          questionId,
          selectedAnswerId: selected.id,
          isCorrect: selected.isCorrect,
          basePoints: win ? 1 : 0,
          multiplier: 1,
          awardedPoints: win ? 1 : 0,
          oldScore,
          newScore: oldScore + (win ? 1 : 0),
          appliedPowerUp: null,
          responseTime,
          duelOutcome,
          lives: fresh.lives,
        };
        return payload;
      });
      const notices = await this.landStrikes(session.id, playerId, questionId);
      if (notices.length > 0) {
        result.sabotage = notices.map((notice) => ({ type: notice.type, sourceName: notice.sourceName }));
        result.newScore = notices[notices.length - 1].targetScore;
      }
      result.powerOffer = await this.grantSabotageOffer(session.id, playerId, result.isCorrect);
      const freshDuel = (await this.sessions.findOne({ where: { id: session.id } }))?.duelState ?? duel;
      const resolved = await this.duelRoundResolved(freshDuel, questionId);
      if (resolved) await this.closeUnlocked(session.id);
      else await this.state.publish(session.id);
      return { ok: true, result };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not save that answer.';
      if (message.includes('already answered') || isUniqueViolation(error)) {
        return { ok: false, message: 'You already answered this question.' };
      }
      this.logger.error(error instanceof Error ? error.stack : error);
      return { ok: false, message: 'Could not save that answer.' };
    }
  }

  private async duelRoundResolved(duel: DuelState, questionId: string) {
    for (const [left, right] of duel.pairs) {
      const rows = await this.playerAnswers.find({
        where: [
          { playerId: left, questionId, roundIndex: duel.round },
          { playerId: right, questionId, roundIndex: duel.round },
        ],
      });
      if (rows.length < 2) return false;
    }
    return true;
  }

  async useSabotage(sessionId: string, playerId: string, targetId?: string) {
    return this.withLock(sessionId, () => this.useSabotageUnlocked(sessionId, playerId, targetId));
  }

  private async useSabotageUnlocked(sessionId: string, playerId: string, requestedTarget?: string) {
    const session = await this.sessions.findOne({ where: { id: sessionId } });
    const duel = session?.duelState;
    const snapshot = session?.questionSnapshot ?? [];
    const current = session ? snapshot[session.currentQuestionIndex] : undefined;
    if (!session || (session.status !== 'question' && session.status !== 'reveal' && session.status !== 'paused') || !duel || !current) {
      return { ok: false, message: 'That move is not available now.' };
    }
    const offer = (duel.offers ?? []).find((item) => item.playerId === playerId);
    if (!offer || offer.type !== 'stick') return { ok: false, message: 'You do not have that move.' };
    const source = await this.players.findOne({ where: { id: playerId, sessionId } });
    if (!source) return { ok: false, message: 'Player not found in this room.' };
    let targetId = requestedTarget;
    if (session.mode === 'duel') {
      const pair = duel.pairs.find((ids) => ids[0] === playerId || ids[1] === playerId);
      if (!pair) return { ok: false, message: "You're sitting this round." };
      targetId = pair[0] === playerId ? pair[1] : pair[0];
    } else if (!targetId || targetId === playerId) {
      return { ok: false, message: 'Choose another player.' };
    }
    if (!targetId) return { ok: false, message: 'Choose another player.' };
    const target = await this.players.findOne({ where: { id: targetId, sessionId } });
    if (!target) return { ok: false, message: 'That player is not in this room.' };
    const strike: DuelStrike = {
      id: randomUUID(),
      type: offer.type,
      sourceId: playerId,
      sourceName: source.displayName,
      targetId,
    };
    duel.offers = (duel.offers ?? []).filter((item) => item.playerId !== playerId);
    duel.strikes = [...(duel.strikes ?? []), strike];
    session.duelState = { ...duel };
    await this.sessions.save(session);
    const opponentAnswer = await this.playerAnswers.findOne({
      where: { playerId: targetId, questionId: current.id, roundIndex: session.mode === 'duel' ? duel.round : 0 },
    });
    if (opponentAnswer) {
      const notices = await this.landStrikes(sessionId, targetId, current.id);
      const hit = notices[notices.length - 1];
      if (hit) {
        this.state.emit(sessionId, 'sabotage_hit', {
          id: strike.id,
          targetId,
          sourceId: playerId,
          sourceName: source.displayName,
          type: hit.type,
          targetScore: hit.targetScore,
          sourceScore: hit.sourceScore,
        });
      }
    }
    await this.state.publish(sessionId);
    return { ok: true };
  }

  private async grantSabotageOffer(sessionId: string, playerId: string, correct: boolean): Promise<SabotageType | null> {
    if (!correct) return null;
    const session = await this.sessions.findOne({ where: { id: sessionId } });
    if (!session) return null;
    const duel = session.duelState ?? { round: 0, pairs: [], byePlayerId: null, openedAt: '', offers: [], strikes: [] };
    if (session.mode === 'duel' && session.duelState == null) return null;
    const offers = (duel.offers ?? []).filter((offer) => offer.type === 'stick');
    if (offers.some((offer) => offer.playerId === playerId)) return 'stick';
    const rolled = rollSabotage();
    if (!rolled) return null;
    duel.offers = [...offers, { playerId, type: rolled }];
    session.duelState = { ...duel };
    await this.sessions.save(session);
    return rolled;
  }

  private async settleScores(session: GameSession) {
    const snapshot = session.questionSnapshot ?? [];
    const current = snapshot[session.currentQuestionIndex];
    if (!current) return;
    const players = await this.players.find({ where: { sessionId: session.id } });
    for (const player of players) {
      await this.settlePlayerAnswer(session, player.id, current.id);
    }
  }

  private async settlePlayerAnswer(session: GameSession, playerId: string, questionId: string) {
    const roundIndex = session.mode === 'duel' ? session.duelState?.round ?? 0 : 0;
    const row = await this.playerAnswers.findOne({ where: { playerId, questionId, roundIndex } });
    if (!row || row.scoreApplied) return;
    const player = await this.players.findOne({ where: { id: playerId, sessionId: session.id } });
    if (!player) return;
    if (row.awardedPoints > 0) {
      player.totalScore += row.awardedPoints;
      await this.players.save(player);
      this.state.emit(session.id, 'score_updated', {
        playerId: player.id,
        totalScore: player.totalScore,
        questionId,
      });
    }
    row.scoreApplied = true;
    await this.playerAnswers.save(row);
  }

  private async landStrikes(sessionId: string, targetId: string, questionId: string) {
    const session = await this.sessions.findOne({ where: { id: sessionId } });
    const duel = session?.duelState;
    if (!session || !duel) return [];
    const pending = (duel.strikes ?? []).filter((strike) => strike.targetId === targetId);
    if (pending.length === 0) return [];
    const notices: { type: SabotageType; sourceName: string; targetScore: number; sourceScore: number }[] = [];
    for (const strike of pending) {
      if (strike.type !== 'stick') continue;
      await this.settlePlayerAnswer(session, strike.sourceId, questionId);
      await this.settlePlayerAnswer(session, targetId, questionId);
      const target = await this.players.findOne({ where: { id: targetId, sessionId } });
      const source = await this.players.findOne({ where: { id: strike.sourceId, sessionId } });
      if (!target || !source) continue;
      const next = applySabotageScores(strike.type, source.totalScore, target.totalScore);
      source.totalScore = next.attackerScore;
      target.totalScore = next.victimScore;
      await this.players.save([source, target]);
      notices.push({
        type: strike.type,
        sourceName: strike.sourceName || source.displayName,
        targetScore: target.totalScore,
        sourceScore: source.totalScore,
      });
      this.state.emit(sessionId, 'score_updated', { playerId: source.id, totalScore: source.totalScore, questionId });
      this.state.emit(sessionId, 'score_updated', { playerId: target.id, totalScore: target.totalScore, questionId });
    }
    duel.strikes = (duel.strikes ?? []).filter((strike) => strike.targetId !== targetId);
    session.duelState = { ...duel };
    await this.sessions.save(session);
    return notices;
  }

  private armQuestion(sessionId: string, delay: number) {
    this.schedule(sessionId, delay, () => {
      void this.withLock(sessionId, () => this.closeUnlocked(sessionId));
    });
    this.startTicks(sessionId);
  }

  private armPairing(sessionId: string, delay: number) {
    this.schedule(sessionId, delay, () => {
      void this.withLock(sessionId, () => this.openAnnouncedDuelUnlocked(sessionId));
    });
    this.startTicks(sessionId);
  }

  private armReveal(sessionId: string, delay: number) {
    this.schedule(sessionId, delay, () => {
      void this.withLock(sessionId, () => this.advanceUnlocked(sessionId));
    });
    this.startTicks(sessionId);
  }

  private schedule(sessionId: string, delay: number, fn: () => void) {
    const generation = this.bumpGeneration(sessionId);
    const timers = this.ensureTimers(sessionId);
    if (timers.timeout) clearTimeout(timers.timeout);
    timers.timeout = setTimeout(() => {
      if (this.generations.get(sessionId) !== generation) return;
      fn();
    }, Math.max(0, delay));
  }

  private bumpGeneration(sessionId: string) {
    const generation = (this.generations.get(sessionId) ?? 0) + 1;
    this.generations.set(sessionId, generation);
    return generation;
  }

  private startTicks(sessionId: string) {
    const timers = this.ensureTimers(sessionId);
    if (timers.tick) return;
    timers.tick = setInterval(() => {
      void this.emitTick(sessionId);
    }, 1000);
  }

  private async emitTick(sessionId: string) {
    const session = await this.sessions.findOne({ where: { id: sessionId } });
    if (!session || session.status === 'finished' || session.status === 'lobby' || session.status === 'paused') {
      if (session?.status !== 'paused') this.clearTimers(sessionId);
      return;
    }
    const remainingMs =
      (session.status === 'question' || session.status === 'countdown' || session.status === 'pairing') && session.questionEndsAt
        ? Math.max(0, session.questionEndsAt.getTime() - Date.now())
        : session.status === 'reveal' && session.revealEndsAt
          ? Math.max(0, session.revealEndsAt.getTime() - Date.now())
          : 0;
    this.state.emit(sessionId, 'timer_updated', {
      remainingMs,
      status: session.status,
      serverNow: Date.now(),
    });
  }

  private ensureTimers(sessionId: string) {
    const existing = this.timers.get(sessionId);
    if (existing) return existing;
    const created: { timeout?: NodeJS.Timeout; tick?: NodeJS.Timeout } = {};
    this.timers.set(sessionId, created);
    return created;
  }

  private clearTimers(sessionId: string) {
    this.bumpGeneration(sessionId);
    const timers = this.timers.get(sessionId);
    if (!timers) return;
    if (timers.timeout) clearTimeout(timers.timeout);
    if (timers.tick) clearInterval(timers.tick);
    this.timers.delete(sessionId);
  }

  private async withLock<T>(sessionId: string, fn: () => Promise<T>): Promise<T> {
    const previous = this.tails.get(sessionId) ?? Promise.resolve();
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    this.tails.set(
      sessionId,
      previous.then(() => gate),
    );
    await previous.catch(() => undefined);
    try {
      return await fn();
    } finally {
      release();
    }
  }
}

function emptyPlay(card: QuestionCard | null): PlayState {
  return {
    queue: [],
    activePlayerId: null,
    answerEndsAt: null,
    pendingTarget: false,
    winnerId: null,
    card,
    lastResult: null,
  };
}

function isUniqueViolation(error: unknown) {
  return typeof error === 'object' && error !== null && 'driverError' in error
    && (error as { driverError?: { code?: string } }).driverError?.code === '23505';
}
