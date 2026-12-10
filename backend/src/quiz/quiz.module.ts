import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  Answer,
  GameSession,
  PlayerAnswer,
  PowerUp,
  Question,
  QuestionPowerUp,
  Quiz,
  SessionPowerUp,
} from '../entities';
import { QuizController } from './quiz.controller';
import { QuizService } from './quiz.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Quiz,
      Question,
      Answer,
      PowerUp,
      QuestionPowerUp,
      GameSession,
      PlayerAnswer,
      SessionPowerUp,
    ]),
  ],
  controllers: [QuizController],
  providers: [QuizService],
  exports: [QuizService],
})
export class QuizModule {}
