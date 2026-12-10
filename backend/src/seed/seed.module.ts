import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { QuizModule } from '../quiz/quiz.module';
import { SeedService } from './seed.service';

@Module({
  imports: [AuthModule, QuizModule],
  providers: [SeedService],
})
export class SeedModule {}
