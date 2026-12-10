'use client';

import { motion, AnimatePresence } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import { Leaderboard } from './Leaderboard';
import { MoleButton } from './MoleButton';
import { ResultsScreen } from './ResultsScreen';
import { speedPoints } from '@/lib/scoring';
import { useGame } from '@/lib/useGame';
import { loadMute, playCorrect, playDouble, playStart, playTick, playWrong, setMuted } from '@/lib/sounds';

export function PlayScreen({ roomCode, token, displayName }: { roomCode: string; token: string; displayName: string }) {
  const game = useGame({ roomCode, role: 'player', token });
  const [muted, setMuteState] = useState(false);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [showBoard, setShowBoard] = useState(false);
  const [flash, setFlash] = useState<typeof game.result>(null);
  const started = useRef(false);
  const lastTick = useRef<number | null>(null);
  const [board, setBoard] = useState(game.room?.question ?? null);
  const [pop, setPop] = useState<'rise' | 'hide'>('rise');
  const boardRef = useRef(game.room?.question ?? null);
  const boardKey = useRef<string | null>(null);
  const hidingRef = useRef(false);
  const latestQuestion = useRef(game.room?.question);
  latestQuestion.current = game.room?.question;
  const questionToken = game.room?.question
    ? `${game.room.duel?.round ?? 'classic'}:${game.room.question.id}`
    : '';
  const latestToken = useRef(questionToken);
  latestToken.current = questionToken;

  useEffect(() => {
    setMuteState(loadMute());
  }, []);

  useEffect(() => {
    if (game.room?.status === 'question' && !started.current) {
      started.current = true;
      playStart();
    }
    if (game.room?.status === 'lobby') started.current = false;
  }, [game.room?.status]);

  useEffect(() => {
    if (!game.result) return;
    setFlash(game.result);
    if (game.result.appliedPowerUp === 'double_points') playDouble();
    else if (game.result.isCorrect && game.result.awardedPoints > 0) playCorrect();
    else playWrong();
    const timer = window.setTimeout(() => setFlash(null), game.result.appliedPowerUp ? 2600 : 1500);
    return () => window.clearTimeout(timer);
  }, [game.result]);

  useEffect(() => {
    const next = latestQuestion.current;
    if (!next || !questionToken) return undefined;
    const key = latestToken.current;
    if (boardKey.current && boardKey.current !== key) {
      if (!hidingRef.current) {
        hidingRef.current = true;
        setPop('hide');
      }
      const timer = window.setTimeout(() => {
        const fresh = latestQuestion.current;
        if (!fresh) return;
        boardRef.current = fresh;
        boardKey.current = latestToken.current;
        hidingRef.current = false;
        setBoard(fresh);
        setPop('rise');
      }, 460);
      return () => window.clearTimeout(timer);
    }
    if (hidingRef.current) return undefined;
    boardKey.current = key;
    boardRef.current = next;
    setBoard(next);
    return undefined;
  }, [questionToken]);

  const seconds = Math.ceil(game.remainingMs / 1000);
  useEffect(() => {
    const ticking = game.room?.status === 'countdown' || (game.room?.status === 'question' && seconds <= 5);
    if (!ticking || seconds <= 0) return;
    if (lastTick.current === seconds) return;
    lastTick.current = seconds;
    playTick();
  }, [seconds, game.room?.status]);

  const room = game.room;
  const self = room?.self;
  const score = self?.totalScore ?? 0;
  const name = self?.displayName || displayName;
  const rank = room?.leaderboard.find((entry) => entry.playerId === self?.id);
  const playing = Boolean(
    room?.question && (room.status === 'question' || room.status === 'reveal' || room.status === 'paused'),
  );
  const duelMode = room?.mode === 'duel';
  const myMatch = room?.duel?.matches.find((match) => match.playerAId === self?.id || match.playerBId === self?.id) ?? null;
  const sittingOut = Boolean(duelMode && room?.duel && !myMatch);
  const opponentName = myMatch && self
    ? myMatch.playerAId === self.id ? myMatch.playerBName : myMatch.playerAName
    : null;

  async function hit(answerId: string) {
    if (!room?.question || pending || room.yourSelection) return;
    setPending(true);
    setNotice(null);
    const ack = await game.emit<{ ok: boolean; message?: string }>('submit_answer', {
      questionId: room.question.id,
      answerId,
    });
    setPending(false);
    if (!ack.ok) setNotice(ack.message || 'Could not submit that answer.');
  }

  return (
    <main className={`${playing ? 'garden-sky' : 'arcade-sky'} relative min-h-dvh px-3 py-3 text-ink sm:px-6`}>
      {!playing && <Stars />}
      {playing && (
        <>
          <div className="garden-hill left-[-8%] top-[30%] h-40 w-56" />
          <div className="garden-hill right-[-10%] top-[26%] h-48 w-64 opacity-80" />
        </>
      )}
      <div className={`relative mx-auto grid max-w-6xl gap-4 ${playing ? '' : 'lg:grid-cols-[minmax(0,1fr)_320px]'}`}>
        <section>
          {!playing && <header className="sticky top-2 z-20 grid grid-cols-2 gap-2 rounded-3xl bg-ink/90 p-3 text-white shadow-cabinet sm:grid-cols-4">
            <div>
              <div className="text-[11px] uppercase tracking-wide text-white/60">Player</div>
              <div className="truncate font-extrabold" data-testid="player-name">{name}</div>
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wide text-white/60">Score</div>
              <div className="font-display text-3xl leading-none text-gold" data-testid="player-score">{score}</div>
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wide text-white/60">Rank</div>
              <div className="font-display text-2xl leading-none">{rank ? `#${rank.rank}` : '—'}</div>
            </div>
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-[11px] uppercase tracking-wide text-white/60">Room</div>
                <div className="font-display tracking-widest">{room?.roomCode || roomCode}</div>
              </div>
              <button
                type="button"
                className="rounded-full bg-white/10 px-3 py-2 text-xs font-bold"
                onClick={() => {
                  const next = !muted;
                  setMuteState(next);
                  setMuted(next);
                }}
              >
                {muted ? 'Sound off' : 'Sound on'}
              </button>
            </div>
          </header>}

          {!game.connected && (
            <p className="mt-3 rounded-2xl bg-white/80 px-4 py-3 font-bold">Reconnecting… your score is saved.</p>
          )}
          {game.error && <p className="mt-3 rounded-2xl bg-rose-100 px-4 py-3 font-bold text-rose-800">{game.error}</p>}

          {room?.status === 'lobby' && (
            <div className="cabinet mt-4 px-5 py-8 text-center">
              <p className="text-sm font-bold uppercase tracking-[0.18em] text-clay">Waiting room</p>
              <h1 className="font-display mt-2 text-4xl text-ink">{room.quizTitle}</h1>
              <p className="mt-3 text-lg font-extrabold">Waiting for Admin to start the game.</p>
              {room.mode === 'duel' && (
                <p className="mt-2 font-bold text-clay">1v1 mode. Each round pairs you with a different player. First correct hit wins.</p>
              )}
              <div className="mx-auto mt-4 flex max-w-xs justify-center gap-3">
                {[0, 1, 2].map((index) => (
                  <div key={index} className="mole-bob" style={{ animationDelay: `${index * 0.2}s` }}>
                    <div className="h-14 w-16 rounded-[50%] bg-[#c9845a]" />
                  </div>
                ))}
              </div>
              <p className="mt-4 font-bold" data-testid="waiting-score">Your score: 0 points</p>
              <p className="text-sm">{room.players.length} players in room {room.roomCode}</p>
              <ul className="mx-auto mt-4 max-w-sm space-y-2 text-left">
                {room.players.map((player) => (
                  <li key={player.id} className="flex items-center justify-between rounded-2xl bg-white px-3 py-2 font-bold">
                    <span>{player.displayName}</span>
                    <span className="text-xs uppercase text-slate-500">{player.connectionStatus}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {room?.status === 'countdown' && (
            <div className="cabinet mt-4 px-5 py-16 text-center" data-testid="start-countdown">
              <p className="text-sm font-bold uppercase tracking-[0.18em] text-clay">Get ready</p>
              <div className="font-display mt-3 text-8xl leading-none">{Math.max(1, seconds)}</div>
              <p className="mt-4 text-lg font-extrabold">Everyone starts together when this reaches zero.</p>
            </div>
          )}

          {playing && room?.question && board && (
            <div className="relative flex min-h-[calc(100dvh-1.5rem)] flex-col">
              <div className="ml-auto flex w-full max-w-xs flex-col gap-2 sm:absolute sm:right-0 sm:top-0 sm:z-20 sm:w-44">
                <StatPill label="Player" value={name} testId="player-name" />
                <StatPill label={duelMode ? 'Wins' : 'Score'} value={String(score)} testId="player-score" />
                <StatPill label={duelMode ? 'Round' : 'Question'} value={duelMode ? String((room.duel?.round ?? 0) + 1) : `${room.question.index + 1} / ${room.question.count}`} />
                <div className="flex items-center justify-between rounded-full bg-white/90 px-3 py-2 shadow">
                  <div>
                    <div className="text-[11px] font-bold uppercase text-slate-500">{duelMode ? 'Rival' : 'Time'}</div>
                    <div className="font-display truncate text-xl leading-none" data-testid="timer">
                      {duelMode ? opponentName || (sittingOut ? 'Bye' : '—') : clock(seconds)}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="rounded-full bg-sky-100 px-3 py-1 text-xs font-bold text-sky-900"
                    onClick={() => {
                      const next = !muted;
                      setMuteState(next);
                      setMuted(next);
                    }}
                  >
                    {muted ? 'Sound off' : 'Sound'}
                  </button>
                </div>
              </div>

              <div className="flex min-h-0 flex-1 flex-col sm:pr-48">
              <div className={`mx-auto mt-3 max-w-xl rounded-[2rem] border-4 border-[#e09a45] bg-[#fff8ea] px-5 py-4 text-center shadow-lg sm:mt-0 ${room.powerUp?.active ? 'electric-frame' : ''}`}>
                <div className="text-sm font-extrabold text-[#d17b2a]">{room.quizTitle}</div>
                <h2 className="font-display mt-1 text-2xl leading-tight sm:text-3xl">{room.question.content}</h2>
                {room.status !== 'reveal' && !room.yourSelection && !duelMode && (
                  <p className="mt-2 text-sm font-extrabold" data-testid="speed-points">
                    Worth {speedPoints(game.remainingMs, room.question.duration * 1000)} · faster is more
                  </p>
                )}
              </div>

              <AnimatePresence>
                {room.powerUp?.assigned && room.powerUp.active && !room.yourSelection && room.status !== 'reveal' && (
                  <motion.div
                    data-testid="double-banner"
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className="mx-auto mt-3 max-w-xl rounded-2xl bg-gradient-to-r from-cyan-200 via-fuchsia-200 to-amber-200 px-4 py-2 text-center text-ink"
                  >
                    <div className="font-display text-xl">⚡ DOUBLE POINTS ROUND!</div>
                    <div className="text-sm font-extrabold">Correct = (score + speed points) × 2</div>
                  </motion.div>
                )}
              </AnimatePresence>

              {room.status === 'paused' && (
                <div className="mx-auto mt-3 max-w-xl rounded-2xl bg-amber-100 px-4 py-3 text-center font-extrabold text-amber-950">Paused by the host</div>
              )}

              {duelMode && (
                <div className="mx-auto mt-3 max-w-xl rounded-2xl bg-white/90 px-4 py-3 text-center shadow" data-testid="duel-banner">
                  <div className="font-display text-2xl">{sittingOut ? 'Sitting this round' : `You vs ${opponentName}`}</div>
                  <p className="text-sm font-extrabold">
                    {room.duel?.reused
                      ? 'Replay — still tied for the lead. First correct hit wins.'
                      : sittingOut
                        ? 'You get a different opponent next round.'
                        : 'No timer. First correct hit wins.'}
                  </p>
                  {myMatch?.winnerId && (
                    <p className="mt-1 font-extrabold text-emerald-700">
                      {myMatch.winnerId === self?.id ? 'You were faster.' : `${opponentName} was faster.`}
                    </p>
                  )}
                  {myMatch?.status === 'draw' && <p className="mt-1 font-extrabold text-rose-700">Draw. Neither hit was correct.</p>}
                </div>
              )}

              {sittingOut ? (
                <div className="mx-auto mt-6 w-full max-w-xl flex-1 rounded-3xl bg-white/90 p-5 text-center">
                  <p className="font-extrabold">Matches this round</p>
                  <ul className="mt-3 space-y-2">
                    {room.duel?.matches.map((match) => (
                      <li key={`${match.playerAId}-${match.playerBId}`} className="rounded-2xl bg-emerald-50 px-3 py-2 font-bold">
                        {match.playerAName} vs {match.playerBName}
                        {match.winnerId ? ` · ${match.winnerId === match.playerAId ? match.playerAName : match.playerBName} wins` : match.status === 'draw' ? ' · draw' : ''}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
              <div className="mx-auto grid w-full max-w-5xl flex-1 grid-cols-2 content-center gap-x-10 gap-y-2">
                {board.answers.map((answer, index) => {
                  const live = board.id === room.question?.id;
                  const selected = live ? room.yourSelection?.answerId === answer.id : false;
                  const correctId = live ? room.question?.correctAnswerId : undefined;
                  let tone: 'idle' | 'correct' | 'wrong' | 'reveal' | 'dim' = 'idle';
                  if (!live || pop === 'hide') tone = 'idle';
                  else if (room.status === 'reveal' && correctId) {
                    if (answer.id === correctId) tone = 'reveal';
                    else if (selected) tone = 'wrong';
                    else tone = 'dim';
                  } else if (selected && room.yourSelection?.isCorrect && (!duelMode || room.yourSelection.awardedPoints > 0)) tone = 'correct';
                  else if (selected) tone = 'wrong';
                  const locked = pop === 'hide' || room.status !== 'question' || Boolean(room.yourSelection) || pending || !live;
                  return (
                    <MoleButton
                      key={answer.id}
                      label={answer.label}
                      content={answer.content}
                      index={index}
                      disabled={locked}
                      tone={tone}
                      pop={board.id === room.question?.id ? pop : 'hide'}
                      onHit={() => void hit(answer.id)}
                    />
                  );
                })}
              </div>
              )}
              </div>

              {notice && <p className="mt-3 text-center font-bold text-rose-800">{notice}</p>}
              {room.status === 'reveal' && !room.yourSelection && !duelMode && (
                <p className="mt-3 text-center text-lg font-extrabold text-white drop-shadow">Time&apos;s up</p>
              )}
              {room.question.explanation && room.status === 'reveal' && (
                <p className="mx-auto mt-3 max-w-xl rounded-2xl bg-white/90 px-3 py-2 text-sm font-bold">{room.question.explanation}</p>
              )}

              <button type="button" className="mt-3 w-full rounded-2xl bg-white/90 py-3 font-bold text-ink sm:hidden" onClick={() => setShowBoard((value) => !value)}>
                {rank ? `You are #${rank.rank}` : 'Leaderboard'}
              </button>
              {showBoard && (
                <div className="mt-3 sm:hidden">
                  <Leaderboard entries={room.leaderboard} highlightId={self?.id} />
                </div>
              )}
            </div>
          )}

          {room?.status === 'finished' && room.results && (
            <div className="mt-4">
              <ResultsScreen results={room.results} selfId={self?.id} />
            </div>
          )}
        </section>
        {!playing && (
          <aside className="hidden lg:block">
            {room && <Leaderboard entries={room.leaderboard} highlightId={self?.id} />}
          </aside>
        )}
      </div>
      <AnimatePresence>
        {flash?.appliedPowerUp === 'double_points' && (
          <motion.div
            data-testid="double-effect"
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            className="pointer-events-none fixed inset-0 z-40 grid place-items-center bg-fuchsia-950/35 px-4"
          >
            <div className="electric-frame rounded-[32px] bg-white px-6 py-6 text-center text-ink">
              <div className="font-display text-4xl text-fuchsia-700">DOUBLE POINTS x2!</div>
              <div className="mt-2 text-lg font-extrabold">
                ({flash.oldScore} + {flash.basePoints}) × 2 = {flash.newScore}
              </div>
              <div className="font-display text-5xl text-emerald-600">{flash.oldScore} → {flash.newScore}</div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {flash && flash.appliedPowerUp !== 'double_points' && (
          <motion.div
            key={`${flash.questionId}-${flash.selectedAnswerId}`}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className={`pointer-events-none fixed bottom-6 left-1/2 z-30 -translate-x-1/2 rounded-full px-5 py-3 font-display text-2xl text-white ${
              flash.duelOutcome === 'win' || (flash.isCorrect && flash.duelOutcome !== 'slow') ? 'bg-emerald-600' : 'bg-rose-600'
            }`}
          >
            {flash.duelOutcome === 'win' ? 'You win!' : flash.duelOutcome === 'slow' ? 'Too slow' : flash.isCorrect ? `+${flash.awardedPoints}` : 'Wrong Answer'}
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
}

function StatPill({ label, value, testId }: { label: string; value: string; testId?: string }) {
  return (
    <div className="rounded-full bg-white/90 px-3 py-2 shadow">
      <div className="text-[11px] font-bold uppercase text-slate-500">{label}</div>
      <div className="truncate font-display text-xl leading-none" data-testid={testId}>{value}</div>
    </div>
  );
}

function clock(seconds: number) {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function Stars() {
  const stars = [
    [8, 12], [18, 28], [30, 8], [72, 16], [84, 30], [92, 10], [60, 22],
  ];
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {stars.map(([left, top]) => (
        <span key={`${left}-${top}`} className="star" style={{ left: `${left}%`, top: `${top}%` }} />
      ))}
    </div>
  );
}
