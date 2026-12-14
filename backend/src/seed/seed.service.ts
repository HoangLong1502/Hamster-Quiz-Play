import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { AuthService } from '../auth/auth.service';
import { QuizService } from '../quiz/quiz.service';

@Injectable()
export class SeedService implements OnModuleInit {
  private readonly logger = new Logger(SeedService.name);

  constructor(
    private readonly auth: AuthService,
    private readonly quizzes: QuizService,
  ) {}

  async onModuleInit() {
    await this.auth.ensureAdmin();
    await this.quizzes.ensureDefaultPowerUp();
    await this.quizzes.ensureSampleQuiz();
    await this.quizzes.ensureCapitalismQuiz();
    this.logger.log('Seed data is ready');
  }
}
