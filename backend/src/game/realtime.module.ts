import { Module } from '@nestjs/common';
import { AppEvents } from './app-events';
import { GameNotifier } from './game-notifier';

@Module({
  providers: [GameNotifier, AppEvents],
  exports: [GameNotifier, AppEvents],
})
export class RealtimeModule {}
