'use client';

import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { PlayScreen } from '@/components/game/PlayScreen';
import { ApiError, clearPlayer, readPlayer, writePlayer } from '@/lib/api';

interface PublicRoom {
  roomCode: string;
  quizTitle: string;
  status: string;
  playerCount: number;
}

export default function JoinPage() {
  const params = useParams<{ code: string }>();
  const code = String(params.code || '').toUpperCase();
  const [room, setRoom] = useState<PublicRoom | null>(null);
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [savedName, setSavedName] = useState<string | null>(null);
  const [joined, setJoined] = useState<{ token: string; displayName: string } | null>(null);

  if (typeof window !== 'undefined') {
    (window as Window & { __qpReact?: boolean }).__qpReact = true;
  }

  function enter(player: { token: string; displayName: string }) {
    const pending = window as Window & { __qpPendingPlay?: string };
    if (pending.__qpPendingPlay === code) pending.__qpPendingPlay = '';
    const search = window.location.search;
    window.history.replaceState(null, '', `/play/${code}${search}`);
    setJoined(player);
  }

  useEffect(() => {
    const saved = readPlayer(code);
    setSavedName(saved?.displayName ?? null);
    const pending = window as Window & { __qpPendingPlay?: string };
    if (pending.__qpPendingPlay === code && saved) enter(saved);
    const onJoined = () => {
      const latest = readPlayer(code);
      if ((window as Window & { __qpPendingPlay?: string }).__qpPendingPlay === code && latest) enter(latest);
    };
    window.addEventListener('qp-joined', onJoined);
    fetch(`/api/join/${code}`)
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.message || 'Room not found.');
        setRoom(body as PublicRoom);
      })
      .catch((reason: Error) => setError(reason.message));
    return () => window.removeEventListener('qp-joined', onJoined);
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
      enter({ token: body.sessionToken, displayName: body.displayName });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not join.');
      setBusy(false);
    }
  }

  function continueSaved() {
    const saved = readPlayer(code);
    if (saved) enter(saved);
  }

  if (joined) {
    return <PlayScreen roomCode={code} token={joined.token} displayName={joined.displayName} />;
  }

  const title = room?.quizTitle || 'Finding the room…';

  return (
    <main style={shell}>
      <style>{sheetCss}</style>
      <div style={hillLeft} />
      <div style={hillRight} />
      <div style={hero}>
        <div style={moleBadge}>
          <svg viewBox="0 0 120 92" width="84" height="64" aria-hidden>
            <ellipse cx="60" cy="58" rx="40" ry="28" fill="#f0b27a" />
            <ellipse cx="60" cy="62" rx="28" ry="18" fill="#ffe0c2" />
            <ellipse cx="28" cy="36" rx="14" ry="16" fill="#f0b27a" />
            <ellipse cx="92" cy="36" rx="14" ry="16" fill="#f0b27a" />
            <ellipse cx="28" cy="38" rx="7" ry="9" fill="#ffd0dc" />
            <ellipse cx="92" cy="38" rx="7" ry="9" fill="#ffd0dc" />
            <path d="M38 22 Q60 6 82 22 Q60 14 38 22" fill="#7ad7ff" />
            <circle cx="48" cy="56" r="5" fill="#1b1024" />
            <circle cx="72" cy="56" r="5" fill="#1b1024" />
            <ellipse cx="60" cy="66" rx="6" ry="4" fill="#e07a7a" />
            <path d="M50 74 Q60 84 70 74" fill="none" stroke="#1b1024" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </div>
        <p style={eyebrow}>Join game</p>
      </div>
      <form onSubmit={join} className="join-sheet" style={sheet}>
        <h1 style={titleStyle} suppressHydrationWarning>{title}</h1>
        <div style={metaRow} data-join-meta>
          <span style={codePill}>Room {room?.roomCode || code}</span>
          {room && <span style={countPill}>{room.playerCount} playing</span>}
        </div>
        <label style={labelStyle} htmlFor="player-name">
          Your name
          <input
            id="player-name"
            required
            maxLength={24}
            autoComplete="nickname"
            enterKeyHint="done"
            style={inputStyle}
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Type your name"
          />
        </label>
        {error && <p style={errorStyle}>{error}</p>}
        <button type="submit" disabled={busy || room?.status === 'finished'} style={primaryButton}>
          {busy ? 'Joining…' : 'Join game'}
        </button>
        {savedName && (
          <button type="button" onClick={continueSaved} style={secondaryButton}>
            Continue as {savedName}
          </button>
        )}
        {savedName && (
          <button
            type="button"
            style={textButton}
            onClick={() => {
              clearPlayer(code);
              setSavedName(null);
            }}
          >
            Use a different name
          </button>
        )}
        {room?.status === 'finished' && <p style={endedStyle}>This game has ended.</p>}
      </form>
    </main>
  );
}

const sheetCss = `
  .join-sheet { border-radius: 32px 32px 0 0; }
  @media (min-width: 720px) {
    .join-sheet { border-radius: 32px; margin: 0 auto 28px; }
  }
`;

const shell: React.CSSProperties = {
  minHeight: '100dvh',
  display: 'flex',
  flexDirection: 'column',
  position: 'relative',
  overflow: 'hidden',
  color: '#24140f',
  fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  background:
    'radial-gradient(circle at 84% 11%, #ffe56a 0 22px, rgba(255,229,106,0.35) 23px 34px, transparent 36px), linear-gradient(180deg, #79d2ff 0%, #e5f7ff 30%, #8ed86a 30.2%, #4ea844 100%)',
  backgroundRepeat: 'no-repeat',
  backgroundSize: '100% 100%',
};

const hillLeft: React.CSSProperties = {
  position: 'absolute',
  left: -46,
  top: 92,
  width: 150,
  height: 110,
  borderRadius: '50%',
  background: '#6fce62',
};

const hillRight: React.CSSProperties = {
  position: 'absolute',
  right: -30,
  bottom: 180,
  width: 120,
  height: 90,
  borderRadius: '50%',
  background: '#5cbe52',
  opacity: 0.85,
};

const hero: React.CSSProperties = {
  position: 'relative',
  flex: 1,
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'flex-end',
  padding: '28px 24px 18px',
};

const moleBadge: React.CSSProperties = {
  width: 112,
  height: 112,
  borderRadius: '50%',
  display: 'grid',
  placeItems: 'center',
  background: 'rgba(255,255,255,0.92)',
  boxShadow: '0 16px 40px rgba(40, 90, 20, 0.16)',
};

const eyebrow: React.CSSProperties = {
  margin: '14px 0 0',
  padding: '6px 14px',
  borderRadius: 999,
  background: 'rgba(255,255,255,0.88)',
  color: '#d17b2a',
  fontSize: 12,
  fontWeight: 800,
  letterSpacing: '0.16em',
  textTransform: 'uppercase',
};

const sheet: React.CSSProperties = {
  position: 'relative',
  width: 'min(100%, 440px)',
  boxSizing: 'border-box',
  marginTop: 'auto',
  padding: '26px 20px max(28px, env(safe-area-inset-bottom))',
  background: '#fff',
  boxShadow: '0 -18px 50px rgba(36, 70, 16, 0.14)',
};

const titleStyle: React.CSSProperties = {
  margin: 0,
  textAlign: 'center',
  fontSize: 30,
  lineHeight: 1.15,
  fontWeight: 800,
};

const metaRow: React.CSSProperties = {
  marginTop: 14,
  display: 'flex',
  justifyContent: 'center',
  flexWrap: 'wrap',
  gap: 8,
};

const codePill: React.CSSProperties = {
  borderRadius: 999,
  background: '#fff1dc',
  color: '#b86a1e',
  padding: '6px 12px',
  fontSize: 13,
  fontWeight: 800,
  letterSpacing: '0.08em',
};

const countPill: React.CSSProperties = {
  borderRadius: 999,
  background: '#eef8e6',
  color: '#3d7a32',
  padding: '6px 12px',
  fontSize: 13,
  fontWeight: 800,
};

const labelStyle: React.CSSProperties = {
  display: 'block',
  marginTop: 20,
  fontSize: 13,
  fontWeight: 800,
  color: '#6b4a32',
};

const inputStyle: React.CSSProperties = {
  display: 'block',
  width: '100%',
  boxSizing: 'border-box',
  marginTop: 8,
  height: 52,
  borderRadius: 16,
  border: '1.5px solid #f0d3ae',
  background: '#fff',
  color: '#1f140e',
  padding: '0 16px',
  fontSize: 16,
  outline: 'none',
};

const errorStyle: React.CSSProperties = {
  margin: '12px 0 0',
  borderRadius: 14,
  background: '#fff1f2',
  color: '#be123c',
  padding: '10px 12px',
  fontSize: 14,
  fontWeight: 800,
};

const primaryButton: React.CSSProperties = {
  display: 'block',
  width: '100%',
  height: 54,
  marginTop: 16,
  border: 'none',
  borderRadius: 16,
  background: '#f0942a',
  color: '#fff',
  fontSize: 17,
  fontWeight: 800,
  boxShadow: '0 8px 0 #d97816',
};

const secondaryButton: React.CSSProperties = {
  display: 'block',
  width: '100%',
  height: 50,
  marginTop: 10,
  borderRadius: 16,
  border: '1.5px solid #f0d3ae',
  background: '#fff',
  color: '#24140f',
  fontSize: 16,
  fontWeight: 800,
};

const textButton: React.CSSProperties = {
  display: 'block',
  width: '100%',
  marginTop: 8,
  border: 'none',
  background: 'transparent',
  color: '#a06a3c',
  fontSize: 14,
  fontWeight: 800,
  padding: '10px 0',
};

const endedStyle: React.CSSProperties = {
  margin: '12px 0 0',
  textAlign: 'center',
  fontWeight: 800,
};
