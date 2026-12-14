'use client';

import { useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import type { AnswerResult, RoomSnapshot, SabotageHit } from './types';

export function socketUrl() {
  if (typeof window !== 'undefined') {
    const host = window.location.hostname;
    const local = host === 'localhost' || host === '127.0.0.1' || host === '::1';
    if (!local) return window.location.origin;
  }
  if (process.env.NEXT_PUBLIC_SOCKET_URL) return process.env.NEXT_PUBLIC_SOCKET_URL;
  if (typeof window !== 'undefined') return window.location.origin;
  return 'http://localhost:3001';
}

interface Timing {
  remainingMs: number;
  status: string;
  receivedAt: number;
}

export function useGame(options: { roomCode: string; role: 'admin' | 'player'; token: string }) {
  const [room, setRoom] = useState<RoomSnapshot | null>(null);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AnswerResult | null>(null);
  const [sabotage, setSabotage] = useState<SabotageHit | null>(null);
  const [pulse, setPulse] = useState(false);
  const [timing, setTiming] = useState<Timing | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const socketRef = useRef<Socket | null>(null);
  const questionRef = useRef<string | null>(null);
  const powerRef = useRef(false);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 100);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!options.token || options.roomCode === '------') return undefined;
    const socket = io(socketUrl(), {
      auth: { token: options.token },
      transports: ['websocket', 'polling'],
    });
    socketRef.current = socket;

    const apply = (incoming: RoomSnapshot, personal: boolean) => {
      if (!incoming?.sessionId) return;
      setRoom((prev) => {
        const sameQuestion = Boolean(
          prev?.question?.id &&
            incoming.question?.id === prev.question.id &&
            (prev.duel?.round ?? -1) === (incoming.duel?.round ?? -1),
        );
        const nextSelf = incoming.self ?? prev?.self ?? null;
        const listedLives = incoming.players?.find((player) => player.id === nextSelf?.id)?.lives;
        return {
          ...incoming,
          self: nextSelf ? { ...nextSelf, lives: listedLives ?? nextSelf.lives ?? prev?.self?.lives } : null,
          yourSelection: personal ? incoming.yourSelection ?? null : sameQuestion ? prev?.yourSelection ?? null : null,
          sabotageOffer: (() => {
            const kept = personal ? incoming.sabotageOffer ?? null : sameQuestion ? prev?.sabotageOffer ?? null : null;
            return kept === 'swap' ? null : kept;
          })(),
        };
      });
      const questionKey = incoming.question ? `${incoming.duel?.round ?? -1}:${incoming.question.id}` : null;
      if (incoming.status === 'finished' || (questionRef.current && questionKey !== questionRef.current)) {
        setResult(null);
        setSabotage(null);
      }
      questionRef.current = questionKey;
      const active = Boolean(incoming.powerUp?.active);
      if (active && !powerRef.current) setPulse(true);
      powerRef.current = active;
      setTiming({ remainingMs: incoming.remainingMs, status: incoming.status, receivedAt: Date.now() });
      setError(null);
    };

    const onSnapshot = (payload: RoomSnapshot) => apply(payload, false);

    socket.on('connect', () => {
      setConnected(true);
      socket.emit('join_room', { roomCode: options.roomCode, role: options.role }, (ack: { ok: boolean; message?: string; state?: RoomSnapshot }) => {
        if (!ack?.ok || !ack.state) {
          setError(ack?.message || 'Could not join the game room.');
          return;
        }
        apply(ack.state, true);
      });
    });
    socket.on('disconnect', () => setConnected(false));
    socket.on('room_updated', onSnapshot);
    socket.on('game_started', onSnapshot);
    socket.on('question_changed', onSnapshot);
    socket.on('game_finished', onSnapshot);
    socket.on('leaderboard_updated', (payload: { leaderboard?: RoomSnapshot['leaderboard'] }) => {
      if (!payload?.leaderboard) return;
      setRoom((prev) => (prev ? { ...prev, leaderboard: payload.leaderboard! } : prev));
    });
    socket.on('player_joined', (payload: { player?: RoomSnapshot['players'][number] }) => {
      if (!payload?.player) return;
      setRoom((prev) => {
        if (!prev) return prev;
        const exists = prev.players.some((player) => player.id === payload.player!.id);
        const players = exists
          ? prev.players.map((player) => (player.id === payload.player!.id ? { ...player, ...payload.player! } : player))
          : [...prev.players, payload.player!];
        return { ...prev, players };
      });
    });
    socket.on('score_updated', (payload: { playerId?: string; totalScore?: number }) => {
      if (!payload?.playerId || typeof payload.totalScore !== 'number') return;
      setRoom((prev) => {
        if (!prev || typeof payload.totalScore !== 'number') return prev;
        const score = payload.totalScore;
        const self = prev.self && prev.self.id === payload.playerId ? { ...prev.self, totalScore: score } : prev.self;
        return { ...prev, self };
      });
    });
    socket.on('timer_updated', (payload: { remainingMs: number; status: string }) => {
      if (!payload || typeof payload.remainingMs !== 'number') return;
      setTiming({ remainingMs: payload.remainingMs, status: payload.status, receivedAt: Date.now() });
    });
    socket.on('answer_result', (payload: AnswerResult) => {
      if (!payload?.questionId) return;
      setResult(payload);
      setRoom((prev) => {
        if (!prev) return prev;
        const self = prev.self
          ? { ...prev.self, lives: payload.lives ?? prev.self.lives }
          : prev.self;
        return {
          ...prev,
          yourSelection: {
            answerId: payload.selectedAnswerId,
            isCorrect: payload.isCorrect,
            awardedPoints: payload.awardedPoints,
            appliedPowerUp: payload.appliedPowerUp,
            oldScore: payload.oldScore,
            newScore: payload.newScore,
          },
          self,
          players: typeof payload.lives === 'number' && self
            ? prev.players.map((player) => (player.id === self.id ? { ...player, lives: payload.lives! } : player))
            : prev.players,
          sabotageOffer: (payload.powerOffer ?? prev.sabotageOffer) === 'swap' ? null : payload.powerOffer ?? prev.sabotageOffer ?? null,
        };
      });
    });
    socket.on('powerup_activated', (payload: { active?: boolean }) => {
      if (payload?.active) setPulse(true);
    });
    socket.on('sabotage_hit', (payload: SabotageHit) => {
      if (!payload?.targetId || !payload.id) return;
      setSabotage(payload);
      setRoom((prev) => {
        if (!prev) return prev;
        const self = prev.self && prev.self.id === payload.targetId
          ? { ...prev.self, totalScore: payload.targetScore }
          : prev.self && prev.self.id === payload.sourceId
            ? { ...prev.self, totalScore: payload.sourceScore }
            : prev.self;
        return {
          ...prev,
          self,
          players: prev.players.map((player) => {
            if (player.id === payload.targetId) return { ...player, totalScore: payload.targetScore };
            if (player.id === payload.sourceId) return { ...player, totalScore: payload.sourceScore };
            return player;
          }),
        };
      });
    });

    return () => {
      socket.removeAllListeners();
      socket.disconnect();
    };
  }, [options.roomCode, options.role, options.token]);

  const remainingMs = !timing
    ? 0
    : timing.status === 'paused'
      ? timing.remainingMs
      : Math.max(0, timing.remainingMs - (now - timing.receivedAt));

  function emit<T>(event: string, payload?: unknown) {
    return new Promise<T>((resolve) => {
      const socket = socketRef.current;
      if (!socket?.connected) {
        resolve({ ok: false, message: 'Not connected to the game server.' } as T);
        return;
      }
      const timer = window.setTimeout(() => {
        resolve({ ok: false, message: 'The server did not respond.' } as T);
      }, 8000);
      socket.emit(event, payload ?? {}, (response: T) => {
        window.clearTimeout(timer);
        resolve(response);
      });
    });
  }

  return { room, connected, error, result, sabotage, pulse, setPulse, remainingMs, emit };
}
