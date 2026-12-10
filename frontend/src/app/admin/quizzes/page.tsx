'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';

interface QuizRow {
  id: string;
  title: string;
  description: string;
  status: string;
  questionCount: number;
}

export default function QuizzesPage() {
  const [quizzes, setQuizzes] = useState<QuizRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  function load() {
    api<QuizRow[]>('/quizzes').then(setQuizzes).catch((reason: Error) => setError(reason.message));
  }

  useEffect(() => {
    load();
  }, []);

  async function remove(id: string) {
    if (!window.confirm('Delete this quiz?')) return;
    try {
      await api(`/quizzes/${id}`, { method: 'DELETE' });
      load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not delete the quiz.');
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-display text-4xl">Quizzes</h1>
        <Link href="/admin/quizzes/new" className="rounded-2xl bg-slate-900 px-4 py-2 font-bold text-white">New quiz</Link>
      </div>
      {error && <p className="mt-3 font-bold text-rose-700">{error}</p>}
      <ul className="mt-5 space-y-3">
        {quizzes.map((quiz) => (
          <li key={quiz.id} className="rounded-3xl bg-white p-4 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <Link href={`/admin/quizzes/${quiz.id}`} className="font-display text-2xl text-indigo-700">{quiz.title}</Link>
                <p className="text-sm text-slate-600">{quiz.description}</p>
                <p className="mt-1 text-xs font-bold uppercase text-slate-400">{quiz.status} · {quiz.questionCount} questions</p>
              </div>
              <button type="button" className="text-sm font-bold text-rose-700" onClick={() => void remove(quiz.id)}>Delete</button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
