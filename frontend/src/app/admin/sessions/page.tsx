'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';

interface SessionRow {
  id: string;
  roomCode: string;
  status: string;
  quizTitle: string;
  playerCount: number;
  createdAt: string;
}

export default function SessionsPage() {
  const [sessions, setSessions] = useState<SessionRow[]>([]);

  useEffect(() => {
    api<SessionRow[]>('/sessions').then(setSessions).catch(() => setSessions([]));
  }, []);

  return (
    <div>
      <h1 className="font-display text-4xl">Game sessions</h1>
      <ul className="mt-5 space-y-3">
        {sessions.length === 0 && <li className="text-slate-500">No open rooms. Finished games are removed when you leave the results.</li>}
        {sessions.map((session) => (
          <li key={session.id} className="rounded-3xl bg-white p-4 shadow-sm">
            <Link href={`/admin/sessions/${session.id}`} className="font-display text-2xl text-indigo-700">{session.quizTitle}</Link>
            <div className="text-sm text-slate-600">{session.roomCode} · {session.status} · {session.playerCount} players</div>
          </li>
        ))}
      </ul>
    </div>
  );
}
