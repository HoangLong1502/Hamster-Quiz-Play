import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomBytes } from 'crypto';
import { In, QueryFailedError, Repository } from 'typeorm';
import { buildJoinUrl } from '../common/public-url';
import { GameSession, Player, PlayerAnswer, Question, Quiz, SessionPowerUp } from '../entities';
import { SettingsService } from '../settings/settings.service';
import { normalizeDisplayName } from './display-name';
import { GameStateService } from './game-state.service';

const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

@Injectable()
export class SessionService {
  constructor(
    @InjectRepository(GameSession) private readonly sessions: Repository<GameSession>,
    @InjectRepository(Player) private readonly players: Repository<Player>,
    @InjectRepository(PlayerAnswer) private readonly answers: Repository<PlayerAnswer>,
    @InjectRepository(SessionPowerUp) private readonly sessionPowerUps: Repository<SessionPowerUp>,
    @InjectRepository(Quiz) private readonly quizzes: Repository<Quiz>,
    @InjectRepository(Question) private readonly questions: Repository<Question>,
    private readonly settings: SettingsService,
    private readonly state: GameStateService,
  ) {}

  async create(quizId: string) {
    const quiz = await this.quizzes.findOne({ where: { id: quizId } });
    if (!quiz) throw new NotFoundException('Quiz not found.');
    const questions = await this.questions.find({ where: { quizId }, relations: { answers: true } });
    if (questions.length === 0) {
      throw new BadRequestException('Add at least one question before starting a room.');
    }
    for (const question of questions) {
      const correct = question.answers.filter((answer) => answer.isCorrect).length;
      if (question.answers.length !== 4 || correct !== 1) {
        throw new BadRequestException('Every question needs exactly four answers and one correct answer.');
      }
    }
    const session = await this.sessions.save(
      this.sessions.create({
        quizId,
        roomCode: await this.uniqueRoomCode(),
        status: 'lobby',
        mode: 'classic',
        currentQuestionIndex: -1,
      }),
    );
    return this.adminDetail(session.id);
  }

  async list() {
    await this.purgeFinished();
    const sessions = await this.sessions.find({
      relations: { quiz: true, players: true },
      order: { createdAt: 'DESC' },
      take: 50,
    });
    return sessions.map((session) => ({
      id: session.id,
      roomCode: session.roomCode,
      status: session.status,
      quizTitle: session.quiz?.title ?? 'Quiz',
      quizId: session.quizId,
      playerCount: session.players?.length ?? 0,
      createdAt: session.createdAt,
      startedAt: session.startedAt,
      endedAt: session.endedAt,
    }));
  }

  async purgeFinished() {
    const finished = await this.sessions.find({ where: { status: 'finished' }, select: { id: true } });
    for (const session of finished) await this.removeSession(session.id);
  }

  async discard(id: string) {
    const session = await this.sessions.findOne({ where: { id } });
    if (!session || session.status !== 'finished') return { ok: true };
    await this.removeSession(id);
    return { ok: true };
  }

  private async removeSession(id: string) {
    const players = await this.players.find({ where: { sessionId: id }, select: { id: true } });
    const ids = players.map((player) => player.id);
    if (ids.length > 0) await this.answers.delete({ playerId: In(ids) });
    await this.sessionPowerUps.delete({ sessionId: id });
    await this.players.delete({ sessionId: id });
    await this.sessions.delete({ id });
  }

  adminDetail(id: string) {
    return this.serializeAdmin(id);
  }

  async setMode(id: string, mode: 'classic' | 'duel') {
    const session = await this.sessions.findOne({ where: { id } });
    if (!session) throw new NotFoundException('Game session not found.');
    if (session.status !== 'lobby') {
      throw new BadRequestException('The mode can only change before the game starts.');
    }
    session.mode = mode;
    await this.sessions.save(session);
    await this.state.publish(id);
    return this.serializeAdmin(id);
  }

  requireByCode(roomCode: string) {
    return this.findByCode(roomCode);
  }

  async publicInfo(roomCode: string) {
    const session = await this.findByCode(roomCode);
    const playerCount = await this.players.count({ where: { sessionId: session.id } });
    return {
      roomCode: session.roomCode,
      quizTitle: session.quiz.title,
      status: session.status,
      playerCount,
    };
  }

  async join(roomCode: string, input: { displayName?: string; sessionToken?: string }) {
    const session = await this.findByCode(roomCode);
    if (session.status === 'finished') {
      throw new BadRequestException('This game has already ended.');
    }
    const token = input.sessionToken?.trim();
    if (token) {
      const existing = await this.players.findOne({ where: { sessionToken: token }, relations: { session: true } });
      if (existing && existing.sessionId === session.id) {
        await this.announce(session.id, existing, true);
        return this.playerPayload(session, existing, true);
      }
      if (existing && existing.sessionId !== session.id) {
        throw new BadRequestException('This session token belongs to a different room.');
      }
    }
    let displayName: string;
    try {
      displayName = normalizeDisplayName(input.displayName ?? '');
    } catch (error) {
      throw new BadRequestException(error instanceof Error ? error.message : 'Enter your name to join the game.');
    }
    const displayNameLower = displayName.toLowerCase();
    const taken = await this.players.findOne({ where: { sessionId: session.id, displayNameLower } });
    if (taken) {
      throw new ConflictException('That name is already taken in this room. Choose another name.');
    }
    try {
      const player = await this.players.save(
        this.players.create({
          sessionId: session.id,
          displayName,
          displayNameLower,
          sessionToken: randomBytes(32).toString('hex'),
          totalScore: 0,
          lives: 5,
          connectionStatus: 'offline',
        }),
      );
      await this.announce(session.id, player, false);
      return this.playerPayload(session, player, false);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('That name is already taken in this room. Choose another name.');
      }
      throw error;
    }
  }

  async playerResults(roomCode: string, token: string) {
    const session = await this.findByCode(roomCode);
    const player = await this.players.findOne({ where: { sessionToken: token, sessionId: session.id } });
    if (!player) throw new NotFoundException('Player session not found. Join the room again.');
    if (session.status !== 'finished') {
      throw new BadRequestException('The game is still in progress.');
    }
    const state = await this.state.buildPersonalState(session.id, player.id);
    return state.results;
  }

  async findPlayerForRoom(roomCode: string, token: string) {
    const session = await this.findByCode(roomCode);
    const player = await this.players.findOne({ where: { sessionToken: token, sessionId: session.id } });
    return player ? { player, session } : null;
  }

  async setConnection(playerId: string, status: 'online' | 'offline') {
    await this.players.update({ id: playerId }, { connectionStatus: status });
    const player = await this.players.findOne({ where: { id: playerId } });
    if (player) await this.state.publish(player.sessionId);
  }

  private async announce(sessionId: string, player: Player, reconnected: boolean) {
    const playerCount = await this.players.count({ where: { sessionId } });
    this.state.emit(sessionId, 'player_joined', {
      player: this.state.toPublicPlayer(player),
      playerCount,
      reconnected,
    });
    await this.state.publish(sessionId);
  }

  private async serializeAdmin(id: string) {
    const session = await this.sessions.findOne({
      where: { id },
      relations: { quiz: true, players: true },
    });
    if (!session) throw new NotFoundException('Game session not found.');
    const publicApp = await this.settings.getPublicAppUrl();
    const players = [...(session.players ?? [])].sort((a, b) => a.joinedAt.getTime() - b.joinedAt.getTime());
    return {
      id: session.id,
      roomCode: session.roomCode,
      status: session.status,
      mode: session.mode === 'duel' ? 'duel' : 'classic',
      quiz: { id: session.quizId, title: session.quiz.title, description: session.quiz.description },
      joinUrl: publicApp.url ? buildJoinUrl(publicApp.url, session.roomCode) : null,
      publicUrlError: publicApp.error,
      playerCount: players.length,
      players: players.map((player) => this.state.toPublicPlayer(player)),
      createdAt: session.createdAt,
      startedAt: session.startedAt,
      endedAt: session.endedAt,
    };
  }

  private playerPayload(session: GameSession, player: Player, reconnected: boolean) {
    return {
      playerId: player.id,
      displayName: player.displayName,
      sessionToken: player.sessionToken,
      totalScore: player.totalScore,
      roomCode: session.roomCode,
      quizTitle: session.quiz.title,
      reconnected,
    };
  }

  private async findByCode(roomCode: string) {
    const session = await this.sessions.findOne({
      where: { roomCode: roomCode.trim().toUpperCase() },
      relations: { quiz: true },
    });
    if (!session) throw new NotFoundException('Room not found. Check the code and try again.');
    return session;
  }

  private async uniqueRoomCode() {
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const code = Array.from({ length: 6 }, () => ROOM_ALPHABET[Math.floor(Math.random() * ROOM_ALPHABET.length)]).join('');
      const existing = await this.sessions.findOne({ where: { roomCode: code } });
      if (!existing) return code;
    }
    throw new BadRequestException('Could not create a room code. Try again.');
  }
}

function isUniqueViolation(error: unknown) {
  if (!(error instanceof QueryFailedError)) return false;
  const code = (error as QueryFailedError & { driverError?: { code?: string } }).driverError?.code;
  return code === '23505';
}
