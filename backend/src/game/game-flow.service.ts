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
import type { AnswerResult, DuelState, LiveQuestion } from './game.types';
import { hasSoleLeader, pairRound } from './duel';
import { AppEvents } from './app-events';
import { calculateScore, isPowerUpType, speedPoints, type PowerUpType } from '../powerups/power-up.registry';
import { GameStateService } from '../session/game-state.service';

const REVEAL_MS = 5000;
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
    const live = await this.sessions.find({ where: [{ status: 'question' }, { status: 'reveal' }, { status: 'countdown' }] });
    for (const session of live) {
      await this.withLock(session.id, async () => {
        const fresh = await this.sessions.findOne({ where: { id: session.id } });
        if (!fresh) return;
        if (fresh.status === 'countdown') {
          const remaining = fresh.questionEndsAt ? fresh.questionEndsAt.getTime() - Date.now() : 0;
          if (remaining <= 0) await this.beginFirstQuestion(fresh.id);
          else this.armCountdown(fresh.id, remaining);
        } else if (fresh.status === 'question') {
          if (fresh.mode === 'duel') return;
          const remaining = fresh.questionEndsAt ? fresh.questionEndsAt.getTime() - Date.now() : 0;
          if (remaining <= 0) await this.closeUnlocked(fresh.id);
          else this.armQuestion(fresh.id, remaining);
        } else if (fresh.status === 'reveal') {
          const remaining = fresh.revealEndsAt ? fresh.revealEndsAt.getTime() - Date.now() : 0;
          if (remaining <= 0) await this.advanceUnlocked(fresh.id);
          else this.armReveal(fresh.id, remaining);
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
    if (session.mode === 'duel') {
      const joined = await this.players.count({ where: { sessionId } });
      if (joined < 2) return { ok: false, message: '1v1 needs at least two players.' };
    }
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
        if (link.powerUp?.type !== 'double_points') continue;
        await this.sessionPowerUps.save(
          this.sessionPowerUps.create({
            sessionId,
            questionId: question.id,
            powerUpId: link.powerUpId,
            isActive: link.powerUp.isActive,
            configuration: link.configuration ?? {},
            activatedAt: link.powerUp.isActive ? new Date() : null,
          }),
        );
      }
    }
    session.questionSnapshot = snapshot;
    session.currentQuestionIndex = -1;
    session.startedAt = new Date();
    session.endedAt = null;
    session.status = 'countdown';
    session.questionEndsAt = new Date(Date.now() + START_COUNTDOWN_MS);
    session.revealEndsAt = null;
    session.pausedRemainingMs = null;
    session.duelState = null;
    await this.sessions.save(session);
    this.armCountdown(sessionId, START_COUNTDOWN_MS);
    await this.state.publish(sessionId, ['game_started']);
    this.logger.log(`Session ${session.roomCode} countdown started`);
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
    if (session.status === 'question' || session.status === 'paused') return this.closeUnlocked(sessionId);
    if (session.status === 'reveal') return this.advanceUnlocked(sessionId);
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
        fresh.totalScore = scored.newScore;
        await manager.save(fresh);
        await manager.save(
          manager.create(PlayerAnswer, {
            playerId,
            questionId,
            selectedAnswerId: selected.id,
            isCorrect: selected.isCorrect,
            basePoints: scored.basePoints,
            multiplier: scored.multiplier,
            awardedPoints: scored.awardedPoints,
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
      await this.state.publish(sessionId);
      this.state.emit(sessionId, 'score_updated', {
        playerId,
        totalScore: result.newScore,
        questionId,
      });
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
    session.questionEndsAt = new Date(Date.now() + question.duration * 1000);
    session.revealEndsAt = null;
    session.pausedRemainingMs = null;
    await this.sessions.save(session);
    this.armQuestion(sessionId, question.duration * 1000);
    await this.state.publish(sessionId, events);
  }

  private async closeUnlocked(sessionId: string) {
    const session = await this.sessions.findOne({ where: { id: sessionId } });
    if (!session || (session.status !== 'question' && session.status !== 'paused')) return { ok: true };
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
    const snapshot = session.questionSnapshot ?? [];
    const nextIndex = session.currentQuestionIndex + 1;
    if (nextIndex >= snapshot.length) return this.finishUnlocked(sessionId);
    await this.openUnlocked(sessionId, nextIndex, ['question_changed']);
    return { ok: true };
  }

  private async finishUnlocked(sessionId: string) {
    const session = await this.sessions.findOne({ where: { id: sessionId } });
    if (!session) return { ok: false, message: 'Game session not found.' };
    if (session.status === 'finished') return { ok: true };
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
      .filter((row) => row.powerUp?.isActive && isPowerUpType(row.powerUp.type))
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
    if (session.mode === 'duel') await this.openDuelUnlocked(sessionId, 0, ['question_changed']);
    else await this.openUnlocked(sessionId, 0, ['question_changed']);
  }

  private async openDuelUnlocked(sessionId: string, round: number, events: string[]) {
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
    const duel: DuelState = {
      round,
      pairs,
      byePlayerId: bye && bye !== '__bye__' ? bye : null,
      openedAt: new Date().toISOString(),
    };
    session.currentQuestionIndex = round % snapshot.length;
    session.status = 'question';
    session.questionEndsAt = null;
    session.revealEndsAt = null;
    session.pausedRemainingMs = null;
    session.duelState = duel;
    await this.sessions.save(session);
    await this.state.publish(sessionId, events);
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
    await this.openDuelUnlocked(sessionId, played, ['question_changed']);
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
        const oldScore = fresh.totalScore;
        fresh.totalScore = oldScore + (win ? 1 : 0);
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
          newScore: fresh.totalScore,
          appliedPowerUp: null,
          responseTime,
          duelOutcome: win ? 'win' : selected.isCorrect ? 'slow' : 'wrong',
        };
        return payload;
      });
      const resolved = await this.duelRoundResolved(duel, questionId);
      if (resolved) await this.closeUnlocked(session.id);
      else await this.state.publish(session.id);
      this.state.emit(session.id, 'score_updated', {
        playerId,
        totalScore: result.newScore,
        questionId,
      });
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
      const won = rows.some((row) => row.awardedPoints > 0);
      if (!won && rows.length < 2) return false;
    }
    return true;
  }

  private armQuestion(sessionId: string, delay: number) {
    this.schedule(sessionId, delay, () => {
      void this.withLock(sessionId, () => this.closeUnlocked(sessionId));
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
      (session.status === 'question' || session.status === 'countdown') && session.questionEndsAt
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

function isUniqueViolation(error: unknown) {
  return typeof error === 'object' && error !== null && 'driverError' in error
    && (error as { driverError?: { code?: string } }).driverError?.code === '23505';
}
