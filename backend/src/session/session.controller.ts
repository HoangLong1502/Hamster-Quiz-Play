import { Body, Controller, Delete, Get, Headers, Param, Patch, Post } from '@nestjs/common';
import { Public } from '../common/public.decorator';
import { GameStateService } from './game-state.service';
import { CreateSessionDto, JoinDto, SetModeDto } from './dto';
import { SessionService } from './session.service';

@Controller()
export class SessionController {
  constructor(
    private readonly sessions: SessionService,
    private readonly state: GameStateService,
  ) {}

  @Post('sessions')
  create(@Body() body: CreateSessionDto) {
    return this.sessions.create(body.quizId);
  }

  @Get('sessions')
  list() {
    return this.sessions.list();
  }

  @Get('sessions/:id/results')
  async results(@Param('id') id: string) {
    const state = await this.state.buildPublicState(id);
    return {
      status: state.status,
      quizTitle: state.quizTitle,
      roomCode: state.roomCode,
      leaderboard: state.leaderboard,
      results: state.results,
    };
  }

  @Get('sessions/:id')
  detail(@Param('id') id: string) {
    return this.sessions.adminDetail(id);
  }

  @Delete('sessions/:id')
  discard(@Param('id') id: string) {
    return this.sessions.discard(id);
  }

  @Patch('sessions/:id/mode')
  setMode(@Param('id') id: string, @Body() body: SetModeDto) {
    return this.sessions.setMode(id, body.mode);
  }

  @Public()
  @Get('join/:code')
  publicInfo(@Param('code') code: string) {
    return this.sessions.publicInfo(code);
  }

  @Public()
  @Post('join/:code')
  join(@Param('code') code: string, @Body() body: JoinDto) {
    return this.sessions.join(code, body);
  }

  @Public()
  @Get('join/:code/results')
  playerResults(@Param('code') code: string, @Headers('x-player-token') token = '') {
    return this.sessions.playerResults(code, token);
  }
}
