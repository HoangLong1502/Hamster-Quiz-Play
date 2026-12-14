'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';

interface Stats {
  quizCount: number;
  questionCount: number;
  sessionCount: number;
  playerCount: number;
  recent: { id: string; roomCode: string; status: string; quizTitle: string; playerCount: number; createdAt: string }[];
}

export default function DashboardPage() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<Stats>('/dashboard').then(setStats).catch((reason: Error) => setError(reason.message));
  }, []);

  if (!stats) return <p>{error || 'Loading dashboard…'}</p>;

  return (
    <div>
      <h1 className="font-display text-4xl">Dashboard</h1>
      <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Card label="Total quizzes" value={stats.quizCount} />
        <Card label="Total questions" value={stats.questionCount} />
        <Card label="Open rooms" value={stats.sessionCount} />
        <Card label="Players in open rooms" value={stats.playerCount} />
      </div>
      <section className="mt-6 rounded-3xl bg-white p-5 shadow-sm">
        <h2 className="font-display text-2xl">Open rooms</h2>
        <ul className="mt-3 divide-y">
          {stats.recent.length === 0 && <li className="py-3 text-sm text-slate-500">No open rooms. Finished games are removed when you leave the results.</li>}
          {stats.recent.map((session) => (
            <li key={session.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <div>
                <Link href={`/admin/sessions/${session.id}`} className="font-extrabold text-indigo-700">{session.quizTitle}</Link>
                <div className="text-sm text-slate-500">{session.roomCode} · {session.playerCount} players · {session.status}</div>
              </div>
              <time className="text-xs text-slate-400">{new Date(session.createdAt).toLocaleString()}</time>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function Card({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-3xl bg-white p-4 shadow-sm">
      <div className="text-sm font-bold text-slate-500">{label}</div>
      <div className="font-display text-4xl">{value}</div>
    </div>
  );
}
