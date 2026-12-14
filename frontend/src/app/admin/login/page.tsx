'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api } from '@/lib/api';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('admin@quizplay.local');
  const [password, setPassword] = useState('admin123');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setPending(true);
    try {
      const result = await api<{ accessToken: string }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      localStorage.setItem('quizplay-admin-token', result.accessToken);
      router.push('/admin');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Login failed.');
      setPending(false);
    }
  }

  return (
    <main className="garden-sky relative grid min-h-dvh place-items-center overflow-hidden px-4 py-10">
      <div className="garden-hill left-[-8%] top-[18%] h-40 w-56" />
      <div className="garden-hill right-[-12%] bottom-[8%] h-52 w-72 opacity-90" />
      <div className="garden-hill left-[8%] bottom-[-4rem] h-36 w-48 opacity-70" />

      <form
        onSubmit={submit}
        className="relative w-full max-w-md rounded-[2rem] border-4 border-[#e09a45] bg-[#fff8ea] px-6 py-7 text-ink shadow-[0_18px_40px_rgba(61,36,12,0.18)]"
      >
        <div className="mx-auto grid h-20 w-20 place-items-center rounded-full bg-[#ffe7c2] shadow-inner">
          <MoleMark />
        </div>
        <p className="mt-4 text-center text-sm font-extrabold uppercase tracking-[0.18em] text-[#d17b2a]">Host console</p>
        <h1 className="font-display mt-1 text-center text-4xl">QuizPlay</h1>
        <p className="mt-1 text-center text-sm font-bold text-[#8a5a32]">Sign in to open the host desk.</p>

        <label className="mt-6 block text-sm font-extrabold text-[#6b3f24]">
          Email
          <input
            className="mt-1 w-full rounded-2xl border-2 border-[#efd3a4] bg-white px-4 py-3 text-slate-900 outline-none ring-[#e09a45] focus:ring-2 [color-scheme:light]"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="username"
          />
        </label>
        <label className="mt-3 block text-sm font-extrabold text-[#6b3f24]">
          Password
          <input
            type="password"
            className="mt-1 w-full rounded-2xl border-2 border-[#efd3a4] bg-white px-4 py-3 text-slate-900 outline-none ring-[#e09a45] focus:ring-2 [color-scheme:light]"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="current-password"
          />
        </label>
        {error && <p className="mt-3 rounded-2xl bg-rose-50 px-3 py-2 text-sm font-extrabold text-rose-700">{error}</p>}
        <button
          className="mt-5 w-full rounded-2xl bg-[#e09a45] py-3 font-extrabold text-white shadow-[0_6px_0_#b86d22] transition active:translate-y-0.5 active:shadow-[0_3px_0_#b86d22] disabled:opacity-70"
          disabled={pending}
        >
          {pending ? 'Signing in…' : 'Sign in'}
        </button>
        <p className="mt-4 text-center text-xs font-bold text-[#a06a3c]">Local account is filled in for you.</p>
      </form>
    </main>
  );
}

function MoleMark() {
  return (
    <svg viewBox="0 0 120 92" className="h-14 w-16" aria-hidden>
      <ellipse cx="60" cy="58" rx="40" ry="28" fill="#f0b27a" />
      <ellipse cx="60" cy="62" rx="28" ry="18" fill="#ffe0c2" />
      <ellipse cx="28" cy="36" rx="14" ry="16" fill="#f0b27a" />
      <ellipse cx="92" cy="36" rx="14" ry="16" fill="#f0b27a" />
      <ellipse cx="28" cy="38" rx="7" ry="9" fill="#ffd0dc" />
      <ellipse cx="92" cy="38" rx="7" ry="9" fill="#ffd0dc" />
      <path d="M38 22 Q60 6 82 22 Q60 14 38 22" fill="#ff8fab" />
      <circle cx="48" cy="56" r="5" fill="#1b1024" />
      <circle cx="72" cy="56" r="5" fill="#1b1024" />
      <circle cx="49.5" cy="54.5" r="1.5" fill="white" />
      <circle cx="73.5" cy="54.5" r="1.5" fill="white" />
      <ellipse cx="60" cy="66" rx="6" ry="4" fill="#e07a7a" />
      <path d="M50 74 Q60 84 70 74" fill="none" stroke="#1b1024" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
