import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { GameSession, Player, Question, Quiz } from '../entities';
import { SessionService } from '../session/session.service';

@Injectable()
export class DashboardService {
  constructor(
    @InjectRepository(Quiz) private readonly quizzes: Repository<Quiz>,
    @InjectRepository(Question) private readonly questions: Repository<Question>,
    @InjectRepository(GameSession) private readonly sessions: Repository<GameSession>,
    @InjectRepository(Player) private readonly players: Repository<Player>,
    private readonly sessionService: SessionService,
  ) {}

  async stats() {
    await this.sessionService.purgeFinished();
    const [quizCount, questionCount, sessionCount, playerCount, recent] = await Promise.all([
      this.quizzes.count(),
      this.questions.count(),
      this.sessions.count(),
      this.players.count(),
      this.sessions.find({
        relations: { quiz: true, players: true },
        order: { createdAt: 'DESC' },
        take: 8,
      }),
    ]);
    return {
      quizCount,
      questionCount,
      sessionCount,
      playerCount,
      recent: recent.map((session) => ({
        id: session.id,
        roomCode: session.roomCode,
        status: session.status,
        quizTitle: session.quiz?.title ?? 'Quiz',
        playerCount: session.players?.length ?? 0,
        createdAt: session.createdAt,
        startedAt: session.startedAt,
        endedAt: session.endedAt,
      })),
    };
  }
}
