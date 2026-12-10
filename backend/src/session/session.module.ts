import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { GameSession, Player, PlayerAnswer, PowerUp, Question, Quiz, SessionPowerUp } from '../entities';
import { RealtimeModule } from '../game/realtime.module';
import { SettingsModule } from '../settings/settings.module';
import { GameStateService } from './game-state.service';
import { SessionController } from './session.controller';
import { SessionService } from './session.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([GameSession, Player, PlayerAnswer, PowerUp, Question, Quiz, SessionPowerUp]),
    SettingsModule,
    RealtimeModule,
  ],
  controllers: [SessionController],
  providers: [SessionService, GameStateService],
  exports: [SessionService, GameStateService, TypeOrmModule],
})
export class SessionModule {}
