'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api } from '@/lib/api';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('admin@quizplay.local');
  const [password, setPassword] = useState('admin123');
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      const result = await api<{ accessToken: string }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      localStorage.setItem('quizplay-admin-token', result.accessToken);
      router.push('/admin');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Login failed.');
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-slate-950 px-4">
      <form onSubmit={submit} className="w-full max-w-md rounded-3xl bg-white p-6 text-slate-900">
        <h1 className="font-display text-4xl">Admin login</h1>
        <p className="mt-1 text-sm text-slate-500">Default local account: admin@quizplay.local / admin123</p>
        <label className="mt-4 block text-sm font-bold">
          Email
          <input className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-900 [color-scheme:light]" value={email} onChange={(event) => setEmail(event.target.value)} />
        </label>
        <label className="mt-3 block text-sm font-bold">
          Password
          <input type="password" className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-900 [color-scheme:light]" value={password} onChange={(event) => setPassword(event.target.value)} />
        </label>
        {error && <p className="mt-3 font-bold text-rose-700">{error}</p>}
        <button className="mt-4 w-full rounded-2xl bg-slate-950 py-3 font-bold text-white">Sign in</button>
      </form>
    </main>
  );
}
