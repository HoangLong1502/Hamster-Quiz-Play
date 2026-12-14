import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import { GameNotifier } from './game-notifier';
import { GameFlowService } from './game-flow.service';
import { GameStateService } from '../session/game-state.service';
import { SessionService } from '../session/session.service';

interface ClientData {
  role?: 'admin' | 'player';
  playerId?: string;
  sessionId?: string;
  adminId?: string;
}

@WebSocketGateway({
  cors: { origin: true, credentials: true },
  pingTimeout: 20000,
  pingInterval: 10000,
})
export class GameGateway implements OnGatewayInit, OnGatewayDisconnect {
  private readonly logger = new Logger(GameGateway.name);
  private readonly playerSockets = new Map<string, string>();

  @WebSocketServer()
  server!: Server;

  constructor(
    private readonly notifier: GameNotifier,
    private readonly flow: GameFlowService,
    private readonly sessions: SessionService,
    private readonly state: GameStateService,
    private readonly jwt: JwtService,
  ) {}

  afterInit(server: Server) {
    this.notifier.bind(server);
    void this.flow.recover();
  }

  async handleDisconnect(client: Socket) {
    const data = client.data as ClientData;
    if (!data.playerId) return;
    if (this.playerSockets.get(data.playerId) !== client.id) return;
    this.playerSockets.delete(data.playerId);
    try {
      await this.sessions.setConnection(data.playerId, 'offline');
    } catch (error) {
      this.logger.warn(`Could not mark player offline: ${error instanceof Error ? error.message : error}`);
    }
  }

  @SubscribeMessage('join_room')
  async joinRoom(client: Socket, payload: { roomCode?: string; role?: string }) {
    const roomCode = payload?.roomCode?.trim();
    if (!roomCode) return { ok: false, message: 'Room code is required.' };
    const token = String(client.handshake.auth?.token ?? '');
    const role = payload.role === 'admin' ? 'admin' : 'player';
    try {
      const session = await this.sessions.requireByCode(roomCode);
      const data = client.data as ClientData;
      if (role === 'admin') {
        const decoded = await this.jwt.verifyAsync<{ sub: string }>(token);
        data.role = 'admin';
        data.adminId = decoded.sub;
        data.sessionId = session.id;
      } else {
        const found = await this.sessions.findPlayerForRoom(roomCode, token);
        if (!found) return { ok: false, message: 'Enter your name on the join page before playing.' };
        data.role = 'player';
        data.playerId = found.player.id;
        data.sessionId = found.session.id;
        const previous = this.playerSockets.get(found.player.id);
        if (previous && previous !== client.id) this.server.sockets.sockets.get(previous)?.disconnect(true);
        this.playerSockets.set(found.player.id, client.id);
        client.join(this.notifier.room(found.session.id));
        await this.sessions.setConnection(found.player.id, 'online');
        const personal = await this.state.buildPersonalState(found.session.id, found.player.id);
        return { ok: true, state: personal };
      }
      client.join(this.notifier.room(session.id));
      const snapshot = await this.state.buildPublicState(session.id);
      return { ok: true, state: snapshot };
    } catch (error) {
      return { ok: false, message: error instanceof Error ? error.message : 'Could not join the room.' };
    }
  }

  @SubscribeMessage('buzz')
  buzz(client: Socket) {
    const data = client.data as ClientData;
    if (data.role !== 'player' || !data.sessionId || !data.playerId) {
      return { ok: false, message: 'Chỉ người chơi trong phòng mới bấm được.' };
    }
    return this.flow.buzz(data.sessionId, data.playerId);
  }

  @SubscribeMessage('play_card')
  playCard(client: Socket, payload?: { targetId?: string }) {
    const data = client.data as ClientData;
    if (data.role !== 'player' || !data.sessionId || !data.playerId) {
      return { ok: false, message: 'Chỉ người chơi mới dùng được thẻ.' };
    }
    if (!payload?.targetId) return { ok: false, message: 'Chọn một nhóm.' };
    return this.flow.playCard(data.sessionId, data.playerId, payload.targetId);
  }

  @SubscribeMessage('admin_call_player')
  callPlayer(client: Socket, payload?: { playerId?: string }) {
    return this.admin(client, (sessionId) => this.flow.callPlayer(sessionId, payload?.playerId));
  }

  @SubscribeMessage('admin_judge')
  judge(client: Socket, payload?: { answerId?: string }) {
    if (!payload?.answerId) return { ok: false, message: 'Chọn đáp án A B C hoặc D.' };
    return this.admin(client, (sessionId) => this.flow.judge(sessionId, payload.answerId!));
  }

  @SubscribeMessage('submit_answer')
  async submitAnswer(client: Socket, payload: { questionId?: string; answerId?: string }) {
    const data = client.data as ClientData;
    if (data.role !== 'player' || !data.sessionId || !data.playerId) {
      return { ok: false, message: 'Only a joined player can answer.' };
    }
    if (!payload?.questionId || !payload.answerId) {
      return { ok: false, message: 'Choose an answer.' };
    }
    const response = await this.flow.submitAnswer(data.sessionId, data.playerId, payload.questionId, payload.answerId);
    if (response.ok && 'result' in response && response.result) {
      client.emit('answer_result', response.result);
    }
    return response;
  }

  @SubscribeMessage('use_sabotage')
  useSabotage(client: Socket, payload?: { targetId?: string }) {
    const data = client.data as ClientData;
    if (data.role !== 'player' || !data.sessionId || !data.playerId) {
      return { ok: false, message: 'Only a joined player can use that move.' };
    }
    return this.flow.useSabotage(data.sessionId, data.playerId, payload?.targetId);
  }

  @SubscribeMessage('admin_start_game')
  start(client: Socket) {
    return this.admin(client, (sessionId) => this.flow.start(sessionId));
  }

  @SubscribeMessage('admin_pause_game')
  pause(client: Socket) {
    return this.admin(client, (sessionId) => this.flow.pause(sessionId));
  }

  @SubscribeMessage('admin_resume_game')
  resume(client: Socket) {
    return this.admin(client, (sessionId) => this.flow.resume(sessionId));
  }

  @SubscribeMessage('admin_skip_question')
  skip(client: Socket) {
    return this.admin(client, (sessionId) => this.flow.skip(sessionId));
  }

  @SubscribeMessage('admin_end_game')
  end(client: Socket) {
    return this.admin(client, (sessionId) => this.flow.end(sessionId));
  }

  @SubscribeMessage('admin_activate_powerup')
  activate(client: Socket, payload: { active?: boolean; type?: string }) {
    if (payload?.type && payload.type !== 'double_points') {
      return { ok: false, message: 'That power-up is not available.' };
    }
    return this.admin(client, (sessionId) => this.flow.activatePowerUp(sessionId, Boolean(payload?.active)));
  }

  private admin(client: Socket, action: (sessionId: string) => Promise<{ ok: boolean; message?: string }>) {
    const data = client.data as ClientData;
    if (data.role !== 'admin' || !data.sessionId) {
      return { ok: false, message: 'Admin controls require you to be in the game room.' };
    }
    return action(data.sessionId);
  }
}
