'use client';

import { QRCodeSVG } from 'qrcode.react';
import { useEffect, useState } from 'react';
import { Leaderboard } from '@/components/game/Leaderboard';
import { ResultsScreen } from '@/components/game/ResultsScreen';
import { api } from '@/lib/api';
import type { SessionDetail } from '@/lib/types';
import { useGame } from '@/lib/useGame';

export function LiveSession({ sessionId }: { sessionId: string }) {
  const [detail, setDetail] = useState<SessionDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [urlDraft, setUrlDraft] = useState('https://');
  const [token, setToken] = useState('');

  async function load() {
    const data = await api<SessionDetail>(`/sessions/${sessionId}`);
    setDetail(data);
  }

  useEffect(() => {
    setToken(localStorage.getItem('quizplay-admin-token') || '');
    load().catch((reason: Error) => setError(reason.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId]);

  const game = useGame({
    roomCode: detail?.roomCode || '------',
    role: 'admin',
    token,
  });

  useEffect(() => {
    if (game.room?.status && detail && game.room.status !== detail.status) {
      setDetail({ ...detail, status: game.room.status });
    }
  }, [game.room?.status, detail]);

  if (!detail || !token) return <p>{error || 'Opening the room…'}</p>;
  const room = game.room;
  const players = room?.players ?? detail.players;
  const status = room?.status ?? detail.status;

  async function command(event: string, payload?: unknown) {
    const ack = await game.emit<{ ok: boolean; message?: string }>(event, payload);
    if (!ack.ok) setError(ack.message || 'The control did not go through.');
    else setError(null);
  }

  async function saveUrl() {
    setError(null);
    try {
      await api('/settings/public-url', { method: 'PUT', body: JSON.stringify({ url: urlDraft }) });
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not save the public URL.');
    }
  }

  async function chooseMode(mode: 'classic' | 'duel') {
    setError(null);
    try {
      const next = await api<SessionDetail>(`/sessions/${sessionId}/mode`, {
        method: 'PATCH',
        body: JSON.stringify({ mode }),
      });
      setDetail(next);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not change the mode.');
    }
  }

  async function copy() {
    if (!detail?.joinUrl) return;
    await navigator.clipboard.writeText(detail.joinUrl);
  }

  const seconds = Math.ceil(game.remainingMs / 1000);
  const power = room?.powerUp;

  return (
    <div className="space-y-4">
      <div className="rounded-3xl bg-white p-5 shadow-sm">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-700">Ready to play</p>
        <h1 className="font-display text-4xl">Quiz: {detail.quiz.title}</h1>
        <p className="mt-1 font-bold">Room code: <span className="font-display tracking-widest">{detail.roomCode}</span></p>
        <p data-testid="player-count">Players joined: {players.length}</p>
        {status === 'lobby' && (
          <div className="mt-4 grid gap-3 sm:grid-cols-2" data-testid="mode-picker">
            <ModeCard
              title="Classic"
              body="Everyone answers together. The timer counts down and faster correct hits score more."
              selected={(room?.mode ?? detail.mode) !== 'duel'}
              onClick={() => void chooseMode('classic')}
            />
            <ModeCard
              title="1v1"
              body="Players are paired each round with someone new. No timer — the first correct hit wins. If the quiz ends in a tie, earlier questions are replayed."
              selected={(room?.mode ?? detail.mode) === 'duel'}
              onClick={() => void chooseMode('duel')}
            />
          </div>
        )}
        {status === 'lobby' && (room?.mode ?? detail.mode) === 'duel' && players.length < 2 && (
          <p className="mt-3 font-bold text-amber-800">1v1 needs at least two players before it can start.</p>
        )}
        {detail.joinUrl ? (
          <div className="mt-4 flex flex-wrap items-center gap-6" data-join-url={detail.joinUrl}>
            <div className="rounded-3xl bg-white p-3 shadow-inner ring-1 ring-slate-200">
              <QRCodeSVG value={detail.joinUrl} size={196} includeMargin />
            </div>
            <div>
              <p className="font-extrabold">Scan to join the game</p>
              <p className="mt-1 max-w-md break-all text-sm text-slate-600">{detail.joinUrl}</p>
              <div className="mt-3 flex gap-2">
                <button type="button" onClick={() => void copy()} className="rounded-xl bg-slate-900 px-4 py-2 font-bold text-white">Copy Link</button>
                {status === 'lobby' && (
                  <button type="button" onClick={() => void command('admin_start_game')} className="rounded-xl bg-emerald-600 px-4 py-2 font-bold text-white">Start Game</button>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-4 rounded-2xl bg-amber-50 p-4">
            <p className="font-extrabold">A public URL is required before a QR code can be created.</p>
            <p className="mt-1 text-sm">{detail.publicUrlError}</p>
            <p className="mt-2 text-sm">Use the address players can open on Wi-Fi, 4G, or 5G. Localhost and private IPs are rejected.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <input className="min-w-64 flex-1 rounded-xl border px-3 py-2" value={urlDraft} onChange={(event) => setUrlDraft(event.target.value)} placeholder="https://quiz.school.edu" />
              <button type="button" onClick={() => void saveUrl()} className="rounded-xl bg-slate-900 px-4 py-2 font-bold text-white">Save public URL</button>
            </div>
          </div>
        )}
      </div>

      {error && <p className="rounded-2xl bg-rose-50 px-4 py-3 font-bold text-rose-800">{error}</p>}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section className="space-y-4">
          <div className="rounded-3xl bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold uppercase text-slate-500">Live control · {status}</div>
                <h2 className="font-display text-2xl">
                  {status === 'finished'
                    ? 'Finished'
                    : room?.mode === 'duel' && room.duel
                      ? `1v1 · Round ${room.duel.round + 1}${room.duel.reused ? ' · replay' : ''}`
                      : room?.question
                        ? `Question ${room.question.index + 1} / ${room.question.count}`
                        : 'Lobby'}
                </h2>
              </div>
              <div className="font-display text-4xl tabular-nums" data-testid="admin-timer">
                {room?.mode === 'duel' && status === 'question'
                  ? 'Race'
                  : status === 'question' || status === 'paused' || status === 'countdown'
                    ? `${seconds}s`
                    : status === 'reveal'
                      ? 'Reveal'
                      : '—'}
              </div>
            </div>
            {status === 'countdown' && <p className="mt-3 text-lg font-bold">Starting together in {seconds}s</p>}
            {status !== 'finished' && status !== 'countdown' && room?.question && <p className="mt-3 text-lg font-bold">{room.question.content}</p>}
            <div className="mt-4 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
              <Stat label="Connected" value={String(room?.answerStats.connectedPlayers ?? 0)} />
              <Stat label="Answered" value={String(room?.answerStats.answered ?? 0)} />
              <Stat label="Correct" value={String(room?.answerStats.correct ?? 0)} />
              <Stat label="Incorrect" value={String(room?.answerStats.incorrect ?? 0)} />
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {status === 'lobby' && <Control label="Start game" onClick={() => void command('admin_start_game')} />}
              {status === 'question' && room?.mode !== 'duel' && <Control label="Pause" onClick={() => void command('admin_pause_game')} />}
              {status === 'paused' && <Control label="Resume" onClick={() => void command('admin_resume_game')} />}
              {(status === 'question' || status === 'paused' || status === 'reveal') && (
                <Control label={room?.mode === 'duel' ? 'Skip round' : 'Skip question'} onClick={() => void command('admin_skip_question')} />
              )}
              {status !== 'finished' && <Control label={status === 'lobby' ? 'Cancel room' : 'End game'} onClick={() => void command('admin_end_game')} danger />}
            </div>
            {power && (status === 'question' || status === 'paused') && (
              <div className="mt-4 rounded-2xl bg-fuchsia-50 p-4">
                <div className="font-extrabold">Active power-up</div>
                {!power.assigned && <p className="text-sm">Double Points is not assigned to this question.</p>}
                {power.assigned && !power.globallyEnabled && (
                  <p className="text-sm">Double Points is assigned, but it is switched off in Settings.</p>
                )}
                {power.assigned && power.globallyEnabled && (
                  <>
                    <p className="text-sm">Double Points x2 is {power.active ? 'active' : 'inactive'} for players who have not answered yet.</p>
                    <button
                      type="button"
                      className="mt-2 rounded-xl bg-fuchsia-700 px-4 py-2 text-sm font-bold text-white"
                      onClick={() => void command('admin_activate_powerup', { type: 'double_points', active: !power.active })}
                    >
                      {power.active ? 'Deactivate Double Points' : 'Activate Double Points'}
                    </button>
                  </>
                )}
              </div>
            )}
            {room?.mode === 'duel' && room.duel && status !== 'lobby' && status !== 'countdown' && (
              <ul className="mt-4 space-y-2" data-testid="duel-pairings">
                {room.duel.matches.map((match) => (
                  <li key={`${match.playerAId}-${match.playerBId}`} className="rounded-2xl bg-slate-50 px-3 py-2 font-bold">
                    {match.playerAName} vs {match.playerBName}
                    {match.winnerId
                      ? ` · ${match.winnerId === match.playerAId ? match.playerAName : match.playerBName} wins`
                      : match.status === 'draw'
                        ? ' · draw'
                        : ' · racing'}
                  </li>
                ))}
                {room.duel.byePlayerId && (
                  <li className="rounded-2xl bg-amber-50 px-3 py-2 font-bold">
                    Sitting out: {players.find((player) => player.id === room.duel?.byePlayerId)?.displayName ?? 'A player'}
                  </li>
                )}
              </ul>
            )}
            {room?.question?.correctAnswerId && status === 'reveal' && (
              <p className="mt-3 text-sm font-bold text-emerald-700">Correct answer revealed to players.</p>
            )}
          </div>
          <div className="rounded-3xl bg-white p-5 shadow-sm">
            <h2 className="font-display text-2xl">Players in the room</h2>
            <ul className="mt-3 divide-y">
              {players.map((player) => (
                <li key={player.id} className="flex items-center justify-between py-2">
                  <span className="font-bold">{player.displayName}</span>
                  <span className="text-sm text-slate-500">{player.totalScore} {(room?.mode ?? detail.mode) === 'duel' ? 'wins' : 'pts'} · {player.connectionStatus}</span>
                </li>
              ))}
              {players.length === 0 && <li className="py-3 text-sm text-slate-500">Nobody has joined yet.</li>}
            </ul>
          </div>
          {status === 'finished' && room?.results && <ResultsScreen results={room.results} />}
        </section>
        <Leaderboard entries={room?.leaderboard ?? []} />
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-slate-50 px-3 py-2">
      <div className="text-xs uppercase text-slate-500">{label}</div>
      <div className="font-display text-2xl">{value}</div>
    </div>
  );
}

function ModeCard({
  title,
  body,
  selected,
  onClick,
}: {
  title: string;
  body: string;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-testid={`mode-${title.toLowerCase()}`}
      className={`rounded-2xl border-2 p-4 text-left ${selected ? 'border-emerald-600 bg-emerald-50' : 'border-slate-200 bg-white'}`}
    >
      <div className="font-display text-2xl">{title}</div>
      <p className="mt-1 text-sm font-bold text-slate-600">{body}</p>
    </button>
  );
}

function Control({ label, onClick, danger }: { label: string; onClick: () => void; danger?: boolean }) {
  return (
    <button type="button" onClick={onClick} className={`rounded-xl px-4 py-2 font-bold text-white ${danger ? 'bg-rose-600' : 'bg-slate-900'}`}>
      {label}
    </button>
  );
}
