import { Injectable } from '@nestjs/common';
import type { Server } from 'socket.io';

@Injectable()
export class GameNotifier {
  private server?: Server;

  bind(server: Server) {
    this.server = server;
  }

  room(sessionId: string) {
    return `game:${sessionId}`;
  }

  emit(sessionId: string, event: string, payload: unknown) {
    this.server?.to(this.room(sessionId)).emit(event, payload);
  }
}
