'use client';

import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ApiError, clearPlayer, readPlayer, writePlayer } from '@/lib/api';

interface PublicRoom {
  roomCode: string;
  quizTitle: string;
  status: string;
  playerCount: number;
}

export default function JoinPage() {
  const params = useParams<{ code: string }>();
  const router = useRouter();
  const code = String(params.code || '').toUpperCase();
  const [room, setRoom] = useState<PublicRoom | null>(null);
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [savedName, setSavedName] = useState<string | null>(null);

  useEffect(() => {
    const saved = readPlayer(code);
    setSavedName(saved?.displayName ?? null);
    fetch(`/api/join/${code}`)
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.message || 'Room not found.');
        setRoom(body as PublicRoom);
      })
      .catch((reason: Error) => setError(reason.message));
  }, [code]);

  async function join(event: React.FormEvent) {
    event.preventDefault();
    if (!name.trim()) {
      setError('Enter your name to join the game.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const saved = readPlayer(code);
      const sameSavedName = saved && saved.displayName.toLowerCase() === name.trim().toLowerCase();
      const response = await fetch(`/api/join/${code}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          displayName: name,
          sessionToken: sameSavedName ? saved.token : undefined,
        }),
      });
      const body = await response.json();
      if (!response.ok) throw new ApiError(body.message || 'Could not join.', response.status);
      writePlayer(code, { token: body.sessionToken, displayName: body.displayName, playerId: body.playerId });
      router.push(`/play/${code}`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not join.');
      setBusy(false);
    }
  }

  function continueSaved() {
    router.push(`/play/${code}`);
  }

  return (
    <main className="arcade-sky grid min-h-dvh place-items-center px-4 py-8">
      <form onSubmit={join} className="cabinet w-full max-w-md px-5 py-6">
        <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-clay">Join game</p>
        <h1 className="font-display mt-1 text-4xl">{room?.quizTitle || 'Finding the room…'}</h1>
        <p className="mt-2 font-bold">Room code: {room?.roomCode || code}</p>
        {room && <p className="text-sm">{room.playerCount} players already inside</p>}
        <label className="mt-4 block text-sm font-extrabold" htmlFor="player-name">
          Player name
          <input
            id="player-name"
            required
            maxLength={24}
            autoComplete="nickname"
            className="mt-1 w-full rounded-2xl border-2 border-amber-200 bg-white px-3 py-3 text-ink [color-scheme:light]"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Your name"
          />
        </label>
        {error && <p className="mt-3 font-bold text-rose-700">{error}</p>}
        <button disabled={busy || room?.status === 'finished'} className="mt-4 w-full rounded-2xl bg-ink py-3 font-bold text-gold disabled:opacity-50">
          Join Game
        </button>
        {savedName && (
          <button type="button" onClick={continueSaved} className="mt-2 w-full rounded-2xl bg-white py-3 font-bold">
            Continue as {savedName}
          </button>
        )}
        {savedName && (
          <button
            type="button"
            className="mt-2 w-full text-sm font-bold text-slate-600"
            onClick={() => {
              clearPlayer(code);
              setSavedName(null);
            }}
          >
            Use a different name
          </button>
        )}
        {room?.status === 'finished' && <p className="mt-3 font-bold">This game has ended.</p>}
      </form>
    </main>
  );
}
