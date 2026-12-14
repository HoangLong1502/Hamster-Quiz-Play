'use client';

import { QRCodeSVG } from 'qrcode.react';
import { useEffect, useRef, useState } from 'react';
import { Leaderboard } from '@/components/game/Leaderboard';
import { ResultsScreen } from '@/components/game/ResultsScreen';
import { api } from '@/lib/api';
import type { PlayView, SessionDetail } from '@/lib/types';
import { useGame } from '@/lib/useGame';

function discardFinishedSession(id: string) {
  const token = localStorage.getItem('quizplay-admin-token');
  void fetch(`/api/sessions/${id}`, {
    method: 'DELETE',
    keepalive: true,
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  }).catch(() => undefined);
}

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

  useEffect(() => {
    if (game.room?.status === 'finished') window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [game.room?.status]);

  const finished = game.room?.status === 'finished' || detail?.status === 'finished';
  const stay = useRef<{ id: string; gen: number } | null>(null);
  useEffect(() => {
    if (!finished) {
      stay.current = null;
      return undefined;
    }
    const gen = (stay.current?.gen ?? 0) + 1;
    const watch = { id: sessionId, gen };
    stay.current = watch;
    let reload = false;
    const onNavigate = (event: Event) => {
      if ((event as Event & { navigationType?: string }).navigationType === 'reload') reload = true;
    };
    const onPageHide = () => {
      if (!reload) discardFinishedSession(sessionId);
    };
    const navigation = (window as Window & { navigation?: EventTarget }).navigation;
    navigation?.addEventListener('navigate', onNavigate);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      navigation?.removeEventListener('navigate', onNavigate);
      window.removeEventListener('pagehide', onPageHide);
      queueMicrotask(() => {
        const current = stay.current;
        const stillHere = current?.id === watch.id && current.gen !== watch.gen;
        if (stillHere || reload) return;
        discardFinishedSession(watch.id);
      });
    };
  }, [finished, sessionId]);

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

  async function copy() {
    if (!detail?.joinUrl) return;
    await navigator.clipboard.writeText(detail.joinUrl);
  }

  const play = room?.play;
  const question = room?.question;
  const showQuestion = (status === 'question' || status === 'reveal') && question;
  const letters = question?.answers ?? [];

  const turnSeconds = play?.activePlayerId ? Math.max(0, Math.ceil(game.remainingMs / 1000)) : null;

  if (showQuestion && question) {
    return (
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
        <section className="rounded-[2rem] border-4 border-slate-950 bg-slate-950 p-5 text-white shadow-xl sm:p-7" data-testid="admin-board">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-300">
                Câu {question.index + 1} / {question.count}
                {play?.cardName ? ` · ${play.cardName}` : ''}
              </p>
              <h1 className="font-display mt-2 text-3xl leading-snug sm:text-4xl">{question.content}</h1>
            </div>
            {turnSeconds != null && <Clock seconds={turnSeconds} light />}
          </div>
          {play?.activeName && status === 'question' && (
            <p className="mt-4 font-extrabold text-emerald-300">Đang chấm cho {play.activeName}. Còn {turnSeconds}s. Chọn A B C D theo lời họ đọc.</p>
          )}
          {!play?.activePlayerId && status === 'question' && !play?.pendingTarget && (
            <p className="mt-4 font-bold text-white/70">Chọn nhóm ở hàng đợi bên cạnh khi họ bấm trả lời.</p>
          )}
          {play?.pendingTarget && (
            <p className="mt-4 font-extrabold text-fuchsia-300">Đúng. Nhóm đó đang chọn mục tiêu của {play.cardName}.</p>
          )}
          {play?.lastResult && (
            <p className={`mt-4 font-extrabold ${play.lastResult.isCorrect ? 'text-emerald-300' : 'text-rose-300'}`}>
              {play.lastResult.displayName}: {play.lastResult.timedOut ? 'Hết 10 giây' : play.lastResult.isCorrect ? 'Đúng' : 'Sai, qua người kế tiếp'}
              {play.lastResult.taken > 0 && play.lastResult.targetName
                ? play.card === 'steal'
                  ? ` · cướp ${play.lastResult.taken} từ ${play.lastResult.targetName}`
                  : ` · tấn công ${play.lastResult.targetName} -${play.lastResult.taken}`
                : ''}
            </p>
          )}
          <div className="mt-6 grid gap-3 sm:grid-cols-2" data-testid="admin-answers">
            {letters.map((answer) => (
              <button
                key={answer.id}
                type="button"
                disabled={status !== 'question' || !play?.activePlayerId}
                className="rounded-2xl bg-white px-4 py-4 text-left font-bold text-slate-950 enabled:hover:bg-emerald-100 disabled:opacity-40"
                onClick={() => void command('admin_judge', { answerId: answer.id })}
              >
                <span className="mr-2 font-display text-3xl text-emerald-700">{answer.label}</span>
                {answer.content}
              </button>
            ))}
          </div>
          {error && <p className="mt-4 rounded-2xl bg-rose-500/20 px-4 py-3 font-bold text-rose-100">{error}</p>}
          <div className="mt-5 flex flex-wrap gap-2">
            <Control label="Câu tiếp" onClick={() => void command('admin_skip_question')} />
            <Control label="Kết thúc" onClick={() => void command('admin_end_game')} danger />
          </div>
        </section>
        <QueueCard play={play} onCall={(playerId) => void command('admin_call_player', { playerId })} />
      </div>
    );
  }

  if (status === 'finished') {
    return (
      <div className="space-y-4" data-testid="admin-finished">
        <div className="rounded-3xl bg-white p-5 shadow-sm">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-700">Game over</p>
          <h1 className="font-display text-4xl">{detail.quiz.title}</h1>
          <p className="mt-1 font-bold">Room code: <span className="font-display tracking-widest">{detail.roomCode}</span></p>
        </div>
        {error && <p className="rounded-2xl bg-rose-50 px-4 py-3 font-bold text-rose-800">{error}</p>}
        {room?.results && <ResultsScreen results={room.results} />}
        <Leaderboard entries={room?.leaderboard ?? []} />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-3xl bg-white p-5 shadow-sm">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-700">Ready to play</p>
        <h1 className="font-display text-4xl">Quiz: {detail.quiz.title}</h1>
        <p className="mt-1 font-bold">Room code: <span className="font-display tracking-widest">{detail.roomCode}</span></p>
        <p data-testid="player-count">Nhóm đã vào: {players.length}</p>
        {status === 'lobby' && (
          <p className="mt-3 font-bold">Bấm Start. Câu hỏi và 4 đáp án hiện ở đây. Người chơi bấm chuông để xếp hàng.</p>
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

      {error && <p className="mt-4 rounded-2xl bg-rose-50 px-4 py-3 font-bold text-rose-800">{error}</p>}
      <div className="mt-4 rounded-3xl bg-white p-5 shadow-sm">
        <h2 className="font-display text-2xl">Nhóm trong phòng</h2>
        <ul className="mt-3 divide-y">
          {players.map((player) => (
            <li key={player.id} className="flex items-center justify-between py-2">
              <span className="font-bold">{player.displayName}</span>
              <span className="text-sm text-slate-500">{player.connectionStatus}</span>
            </li>
          ))}
          {players.length === 0 && <li className="py-3 text-sm text-slate-500">Chưa có ai vào.</li>}
        </ul>
        {status === 'lobby' && (
          <button type="button" onClick={() => void command('admin_end_game')} className="mt-4 rounded-xl bg-rose-600 px-4 py-2 font-bold text-white">Hủy phòng</button>
        )}
      </div>
    </div>
  );
}

function QueueCard({
  play,
  onCall,
}: {
  play: PlayView | null | undefined;
  onCall: (playerId: string) => void;
}) {
  const firstWaiting = play?.queue.find((entry) => entry.status === 'waiting');
  return (
    <aside className="rounded-[2rem] border-4 border-emerald-700 bg-white p-5 shadow-xl" data-testid="buzz-queue">
      <h2 className="font-display text-2xl">Hàng đợi</h2>
      <ul className="mt-3 space-y-2">
        {(play?.queue ?? []).map((entry) => (
          <li key={entry.playerId} className="flex items-center justify-between gap-2 rounded-2xl bg-slate-50 px-3 py-3">
            <div>
              <div className="text-xs font-bold uppercase text-slate-500">#{entry.place}</div>
              <div className="font-extrabold">{entry.displayName}</div>
            </div>
            {entry.status === 'waiting' && entry.playerId === firstWaiting?.playerId && !play?.activePlayerId && (
              <button type="button" className="rounded-xl bg-emerald-600 px-3 py-2 text-sm font-bold text-white" onClick={() => onCall(entry.playerId)}>
                Cho trả lời
              </button>
            )}
            {entry.status === 'active' && <span className="text-sm font-bold text-emerald-700">10s</span>}
            {entry.status === 'wrong' && <span className="text-sm font-bold text-rose-700">Sai</span>}
            {entry.status === 'correct' && <span className="text-sm font-bold text-emerald-700">Đúng</span>}
          </li>
        ))}
        {(play?.queue.length ?? 0) === 0 && <li className="py-3 text-sm text-slate-500">Chưa ai bấm trả lời.</li>}
      </ul>
    </aside>
  );
}

function Clock({ seconds, light = false }: { seconds: number; light?: boolean }) {
  const urgent = seconds <= 3;
  return (
    <div className={`grid h-20 w-20 shrink-0 place-items-center rounded-full border-8 font-display text-4xl ${urgent ? 'border-rose-500 text-rose-500' : light ? 'border-emerald-400 text-emerald-300' : 'border-emerald-600 text-emerald-700'}`}>
      {seconds}
    </div>
  );
}

function Control({ label, onClick, danger }: { label: string; onClick: () => void; danger?: boolean }) {
  return (
    <button type="button" onClick={onClick} className={`rounded-xl px-4 py-2 font-bold text-white ${danger ? 'bg-rose-600' : 'bg-slate-900'}`}>
      {label}
    </button>
  );
}
