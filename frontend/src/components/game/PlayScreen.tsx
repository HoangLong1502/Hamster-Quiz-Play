'use client';

import { useEffect, useRef, useState } from 'react';
import { VolumeControl } from './VolumeControl';
import { ResultsScreen } from './ResultsScreen';
import { loadMute, playCorrect, playDouble, playWrong, startMusic, stopMusic } from '@/lib/sounds';
import { useGame } from '@/lib/useGame';

const CARD_NOTE: Record<string, string> = {
  double_points: 'Đúng được 10 điểm.',
  attack: 'Đúng thì chọn một nhóm để trừ 5 điểm.',
  steal: 'Đúng thì lấy 5 điểm từ một nhóm.',
};

export function PlayScreen({ roomCode, token, displayName }: { roomCode: string; token: string; displayName: string }) {
  const game = useGame({ roomCode, role: 'player', token });
  const [notice, setNotice] = useState<string | null>(null);
  const room = game.room;
  const self = room?.self;
  const play = room?.play;
  const mine = play?.queue.find((entry) => entry.playerId === self?.id) ?? null;
  const score = self?.totalScore ?? 0;
  const name = self?.displayName || displayName;
  const myTurn = mine?.status === 'active';
  const seconds = myTurn ? Math.max(0, Math.ceil(game.remainingMs / 1000)) : null;

  useEffect(() => {
    loadMute();
    startMusic();
    const unlock = () => startMusic();
    window.addEventListener('pointerdown', unlock);
    return () => {
      window.removeEventListener('pointerdown', unlock);
      stopMusic();
    };
  }, []);

  const heard = useRef('');
  useEffect(() => {
    const result = play?.lastResult;
    if (!result || result.playerId !== self?.id) return;
    const key = `${room?.question?.id}:${result.isCorrect}:${result.awardedPoints}:${result.taken}:${result.timedOut ? 1 : 0}`;
    if (heard.current === key) return;
    heard.current = key;
    if (result.timedOut || !result.isCorrect) playWrong();
    else if (result.awardedPoints >= 10) playDouble();
    else playCorrect();
  }, [play?.lastResult, room?.question?.id, self?.id]);

  async function buzz() {
    setNotice(null);
    const ack = await game.emit<{ ok: boolean; message?: string }>('buzz');
    if (!ack.ok) setNotice(ack.message || 'Chưa bấm được.');
  }

  async function useCard(targetId: string) {
    setNotice(null);
    const ack = await game.emit<{ ok: boolean; message?: string }>('play_card', { targetId });
    if (!ack.ok) setNotice(ack.message || 'Chưa chọn được nhóm.');
  }

  const asking = room?.status === 'question';
  const showing = room?.status === 'reveal';
  const finished = room?.status === 'finished';
  const canBuzz = asking && !play?.pendingTarget && !mine;
  const picking = Boolean(asking && play?.pendingTarget && play.winnerId === self?.id);
  const targets = (room?.players ?? []).filter((player) => player.id !== self?.id);
  const timedOut = Boolean(play?.lastResult?.timedOut && play.lastResult.playerId === self?.id);

  return (
    <main className="min-h-dvh bg-[#1c140c] px-4 py-4 text-[#fff8ea]">
      <div className="mx-auto flex min-h-[calc(100dvh-2rem)] max-w-md flex-col gap-4">
        <header className="flex items-center justify-between rounded-[1.6rem] bg-[#2a1c12] px-4 py-3">
          <div>
            <div className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-[#e09a45]">Điểm</div>
            <div className="font-display text-4xl leading-none text-[#ffd27a]" data-testid="player-score">{score}</div>
            <div className="mt-1 max-w-[12rem] truncate text-sm font-bold" data-testid="player-name">{name}</div>
          </div>
          <VolumeControl className="rounded-full bg-[#3a2818] px-3 py-2 text-xs font-bold text-[#fff8ea]" />
        </header>

        {!game.connected && <p className="rounded-2xl bg-white/10 px-4 py-3 font-bold">Đang nối lại… điểm vẫn được giữ.</p>}
        {(game.error || notice) && <p className="rounded-2xl bg-rose-500/20 px-4 py-3 font-bold text-rose-100">{notice || game.error}</p>}

        {room?.status === 'lobby' && (
          <section className="flex flex-1 flex-col justify-center rounded-[2rem] bg-[#fff8ea] px-6 py-10 text-center text-[#1c140c]">
            <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-[#d17b2a]">Phòng chờ</p>
            <h1 className="font-display mt-3 text-4xl">{room.quizTitle}</h1>
            <p className="mt-4 font-bold">Khi câu mở, bấm nút tròn để xếp hàng. Bạn có 10 giây sau khi admin gọi.</p>
            <p className="mt-6 text-sm font-extrabold text-[#a06a3c]">{room.players.length} nhóm · {room.roomCode}</p>
          </section>
        )}

        {(asking || showing) && room?.question && (
          <section className="flex flex-1 flex-col gap-4">
            <div className="rounded-[2rem] bg-[#fff8ea] px-5 py-5 text-center text-[#1c140c]">
              <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-[#d17b2a]">
                Câu {room.question.index + 1}/{room.question.count}
                {play?.cardName ? ` · ${play.cardName}` : ''}
              </p>
              <h1 className="font-display mt-2 text-2xl leading-snug">{room.question.content}</h1>
              {play?.card && <p className="mt-2 text-sm font-bold text-[#6b4a32]">{CARD_NOTE[play.card]}</p>}
            </div>

            <div className="flex flex-1 flex-col items-center justify-center">
              {picking && (
                <div className="w-full rounded-[2rem] bg-[#2a1c12] p-4">
                  <p className="text-center font-display text-3xl">Chọn nhóm</p>
                  <p className="mt-1 text-center text-sm font-bold text-[#e09a45]">
                    {play?.card === 'steal' ? 'Lấy 5 điểm' : 'Trừ 5 điểm'}
                  </p>
                  <div className="mt-4 grid gap-2">
                    {targets.map((player) => (
                      <button
                        key={player.id}
                        type="button"
                        className="rounded-2xl bg-[#fff8ea] px-4 py-4 text-lg font-extrabold text-[#1c140c]"
                        onClick={() => void useCard(player.id)}
                      >
                        {player.displayName}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {!picking && myTurn && (
                <div className="text-center">
                  <div className={`mx-auto grid h-40 w-40 place-items-center rounded-full border-[10px] font-display text-7xl ${seconds != null && seconds <= 3 ? 'border-rose-500 text-rose-300' : 'border-[#ffd27a] text-[#ffd27a]'}`}>
                    {seconds}
                  </div>
                  <p className="mt-4 font-display text-3xl">Đến lượt bạn</p>
                  <p className="mt-1 font-bold text-[#e09a45]">Đọc đáp án trong {seconds} giây.</p>
                </div>
              )}

              {!picking && canBuzz && (
                <button
                  type="button"
                  data-testid="buzz"
                  className="h-56 w-56 rounded-full bg-[#e09a45] text-3xl font-extrabold text-[#1c140c] shadow-[0_20px_50px_rgba(224,154,69,0.35)] active:scale-95"
                  onClick={() => void buzz()}
                >
                  Trả lời
                </button>
              )}

              {!picking && !canBuzz && !myTurn && (
                <div className="text-center">
                  <p className="font-display text-4xl leading-tight">
                    {mine?.status === 'waiting' && `#${mine.place}`}
                    {mine?.status === 'wrong' && (timedOut ? 'Hết giờ' : 'Chưa đúng')}
                    {mine?.status === 'correct' && (play?.lastResult?.awardedPoints ? `+${play.lastResult.awardedPoints}` : 'Đúng')}
                    {!mine && showing && 'Hết câu'}
                    {!mine && asking && (play?.activeName ? play.activeName : 'Chờ')}
                  </p>
                  <p className="mt-2 font-bold text-[#e09a45]">
                    {mine?.status === 'waiting' && 'Bạn đang trong hàng. Mỗi lượt chỉ có 10 giây.'}
                    {mine?.status === 'wrong' && 'Điểm giữ nguyên.'}
                    {mine?.status === 'correct' && play?.lastResult?.taken
                      ? play.card === 'steal'
                        ? `Cướp ${play.lastResult.taken} từ ${play.lastResult.targetName}`
                        : `Tấn công ${play.lastResult.targetName}: -${play.lastResult.taken}`
                      : ''}
                    {!mine && asking && play?.activeName && 'Đang trả lời'}
                    {!mine && asking && !play?.activeName && 'Bấm Trả lời để xếp hàng'}
                  </p>
                </div>
              )}
            </div>
          </section>
        )}

        {finished && (
          <section className="space-y-4" data-testid="player-finished">
            <div className="rounded-[2rem] bg-[#fff8ea] px-5 py-8 text-center text-[#1c140c]">
              <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-emerald-700">Kết thúc</p>
              <p className="font-display mt-2 text-6xl text-[#d17b2a]" data-testid="player-score">{score}</p>
              <p className="font-bold">{name}</p>
            </div>
            {room?.results && <ResultsScreen results={room.results} selfId={self?.id} />}
          </section>
        )}
      </div>
    </main>
  );
}
