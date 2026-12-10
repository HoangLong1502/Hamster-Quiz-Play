'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api } from '@/lib/api';

export default function NewQuizPage() {
  const router = useRouter();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    try {
      const quiz = await api<{ id: string }>('/quizzes', {
        method: 'POST',
        body: JSON.stringify({ title, description }),
      });
      router.push(`/admin/quizzes/${quiz.id}`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not create the quiz.');
    }
  }

  return (
    <form onSubmit={submit} className="max-w-xl rounded-3xl bg-white p-5 shadow-sm">
      <h1 className="font-display text-4xl">New quiz</h1>
      <label className="mt-4 block text-sm font-bold">
        Title
        <input required className="mt-1 w-full rounded-xl border px-3 py-2" value={title} onChange={(event) => setTitle(event.target.value)} />
      </label>
      <label className="mt-3 block text-sm font-bold">
        Description
        <textarea className="mt-1 w-full rounded-xl border px-3 py-2" rows={3} value={description} onChange={(event) => setDescription(event.target.value)} />
      </label>
      {error && <p className="mt-3 font-bold text-rose-700">{error}</p>}
      <button className="mt-4 rounded-2xl bg-slate-900 px-4 py-3 font-bold text-white">Create quiz</button>
    </form>
  );
}
