import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { RealtimeModule } from './realtime.module';
import { SessionModule } from '../session/session.module';
import { GameFlowService } from './game-flow.service';
import { GameGateway } from './game.gateway';

@Module({
  imports: [SessionModule, RealtimeModule, AuthModule],
  providers: [GameFlowService, GameGateway],
})
export class GameModule {}
