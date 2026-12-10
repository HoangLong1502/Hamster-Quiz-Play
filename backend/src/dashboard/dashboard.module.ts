import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { GameSession, Player, Question, Quiz } from '../entities';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';

@Module({
  imports: [TypeOrmModule.forFeature([Quiz, Question, GameSession, Player])],
  controllers: [DashboardController],
  providers: [DashboardService],
})
export class DashboardModule {}
