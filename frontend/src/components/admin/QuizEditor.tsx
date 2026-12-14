'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import type { QuizDetail, QuizQuestion } from '@/lib/types';

interface Draft {
  content: string;
  duration: number;
  explanation: string;
  answers: { content: string; isCorrect: boolean }[];
  doublePoints: boolean;
}

const emptyDraft = (): Draft => ({
  content: '',
  duration: 20,
  explanation: '',
  answers: [
    { content: '', isCorrect: true },
    { content: '', isCorrect: false },
    { content: '', isCorrect: false },
    { content: '', isCorrect: false },
  ],
  doublePoints: false,
});

export function QuizEditor({ quizId }: { quizId: string }) {
  const router = useRouter();
  const [quiz, setQuiz] = useState<QuizDetail | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [selected, setSelected] = useState<string | 'new'>('new');
  const [draft, setDraft] = useState<Draft>(emptyDraft());
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function load() {
    const data = await api<QuizDetail>(`/quizzes/${quizId}`);
    setQuiz(data);
    setTitle(data.title);
    setDescription(data.description);
    return data;
  }

  useEffect(() => {
    load().catch((reason: Error) => setError(reason.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quizId]);

  function edit(question: QuizQuestion) {
    setSelected(question.id);
    setDraft({
      content: question.content,
      duration: question.duration,
      explanation: question.explanation ?? '',
      answers: question.answers.map((answer) => ({ content: answer.content, isCorrect: answer.isCorrect })),
      doublePoints: Boolean(question.powerUp?.enabled),
    });
  }

  function payload() {
    const current = quiz?.questions.find((question) => question.id === selected)?.powerUp?.type ?? null;
    const kept = !draft.doublePoints && current && current !== 'double_points' ? current : null;
    const card = draft.doublePoints ? 'double_points' : kept;
    return {
      content: draft.content,
      duration: Number(draft.duration),
      explanation: draft.explanation,
      answers: draft.answers,
      powerUps: card ? [{ type: card, enabled: true }] : [],
    };
  }

  async function saveQuestion() {
    setBusy(true);
    setError(null);
    try {
      const data = selected === 'new'
        ? await api<QuizDetail>(`/quizzes/${quizId}/questions`, { method: 'POST', body: JSON.stringify(payload()) })
        : await api<QuizDetail>(`/questions/${selected}`, { method: 'PATCH', body: JSON.stringify(payload()) });
      setQuiz(data);
      if (selected === 'new') {
        setDraft(emptyDraft());
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not save the question.');
    } finally {
      setBusy(false);
    }
  }

  async function saveQuiz() {
    setError(null);
    try {
      const data = await api<QuizDetail>(`/quizzes/${quizId}`, {
        method: 'PATCH',
        body: JSON.stringify({ title, description }),
      });
      setQuiz(data);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not save the quiz.');
    }
  }

  async function move(index: number, direction: -1 | 1) {
    if (!quiz) return;
    const ids = quiz.questions.map((question) => question.id);
    const target = index + direction;
    if (target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target], ids[index]];
    const data = await api<QuizDetail>(`/quizzes/${quizId}/reorder`, {
      method: 'POST',
      body: JSON.stringify({ questionIds: ids }),
    });
    setQuiz(data);
  }

  async function removeQuestion(id: string) {
    if (!window.confirm('Delete this question?')) return;
    const data = await api<QuizDetail>(`/questions/${id}`, { method: 'DELETE' });
    setQuiz(data);
    setSelected('new');
    setDraft(emptyDraft());
  }

  async function ready() {
    setBusy(true);
    setError(null);
    try {
      const session = await api<{ id: string }>('/sessions', { method: 'POST', body: JSON.stringify({ quizId }) });
      router.push(`/admin/sessions/${session.id}`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not open a room.');
      setBusy(false);
    }
  }

  async function toggleGlobal(isActive: boolean) {
    await api('/settings/powerups/double-points', { method: 'PUT', body: JSON.stringify({ isActive }) });
    await load();
  }

  if (!quiz) return <p className="text-slate-600">{error || 'Loading quiz…'}</p>;
  const globalOn = quiz.powerUps.find((item) => item.type === 'double_points')?.isActive ?? false;

  return (
    <div className="grid gap-6 xl:grid-cols-[280px_minmax(0,1fr)]">
      <div>
        <div className="rounded-3xl bg-white p-4 shadow-sm">
          <div className="text-xs font-bold uppercase text-slate-500">Questions</div>
          <button
            type="button"
            className="mt-3 w-full rounded-2xl bg-slate-900 px-3 py-2 text-sm font-bold text-white"
            onClick={() => {
              setSelected('new');
              setDraft(emptyDraft());
            }}
          >
            Add question
          </button>
          <ul className="mt-3 space-y-2">
            {quiz.questions.map((question, index) => (
              <li key={question.id} className={`rounded-2xl border px-3 py-2 ${selected === question.id ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200'}`}>
                <button type="button" className="w-full text-left" onClick={() => edit(question)}>
                  <div className="text-sm font-extrabold">Question {index + 1}</div>
                  <div className="line-clamp-2 text-xs text-slate-600">{question.content}</div>
                  {question.powerUp && (
                    <div className="mt-1 text-xs font-bold text-fuchsia-700">
                      <div>Special Function: Double Points x2</div>
                      <div>Status: {question.powerUp.status}</div>
                    </div>
                  )}
                </button>
                <div className="mt-2 flex gap-2 text-xs font-bold">
                  <button type="button" onClick={() => void move(index, -1)}>Up</button>
                  <button type="button" onClick={() => void move(index, 1)}>Down</button>
                  <button type="button" className="text-rose-700" onClick={() => void removeQuestion(question.id)}>Delete</button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="space-y-4">
        <div className="rounded-3xl bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="font-display text-3xl">Quiz editor</h1>
              <p className="text-sm text-slate-500">Status: {quiz.status} · {quiz.questionCount} questions</p>
            </div>
            <button type="button" disabled={busy || quiz.questionCount === 0} onClick={() => void ready()} className="rounded-2xl bg-emerald-600 px-4 py-3 font-bold text-white disabled:opacity-50">
              Ready for Quiz
            </button>
          </div>
          <label className="mt-4 block text-sm font-bold">
            Title
            <input className="mt-1 w-full rounded-xl border px-3 py-2" value={title} onChange={(event) => setTitle(event.target.value)} />
          </label>
          <label className="mt-3 block text-sm font-bold">
            Description
            <textarea className="mt-1 w-full rounded-xl border px-3 py-2" rows={2} value={description} onChange={(event) => setDescription(event.target.value)} />
          </label>
          <button type="button" className="mt-3 rounded-xl bg-slate-900 px-4 py-2 text-sm font-bold text-white" onClick={() => void saveQuiz()}>
            Save quiz details
          </button>
        </div>

        <div className="rounded-3xl bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl">Double Points</h2>
              <p className="text-sm text-slate-600">A correct answer is worth up to 10 speed points. Double Points then uses (current score + those points) × 2. Incorrect answers stay at 0.</p>
            </div>
            <button type="button" onClick={() => void toggleGlobal(!globalOn)} className={`rounded-full px-4 py-2 text-sm font-bold ${globalOn ? 'bg-fuchsia-600 text-white' : 'bg-slate-200'}`}>
              {globalOn ? 'Enabled' : 'Disabled'}
            </button>
          </div>
          <div className="mt-4">
            <h3 className="text-sm font-extrabold uppercase text-slate-500">Questions with special rules</h3>
            {quiz.specialRules.length === 0 && <p className="mt-2 text-sm text-slate-500">No questions use Double Points yet.</p>}
            <ul className="mt-2 space-y-2">
              {quiz.specialRules.map((rule) => (
                <li key={rule.questionId} className="rounded-2xl bg-fuchsia-50 px-3 py-2 text-sm">
                  <div className="font-extrabold">Question {rule.questionNumber}</div>
                  <div>Special Function: {rule.specialFunction}</div>
                  <div>Status: {rule.status}</div>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <form
          className="rounded-3xl bg-white p-5 shadow-sm"
          onSubmit={(event) => {
            event.preventDefault();
            void saveQuestion();
          }}
        >
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-2xl">{selected === 'new' ? 'New question' : 'Edit question'}</h2>
            {selected === 'new' && (
              <button
                type="submit"
                disabled={busy}
                aria-label="Add question"
                title="Add question"
                className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-indigo-600 text-3xl leading-none text-white disabled:opacity-50"
              >
                +
              </button>
            )}
          </div>
          <label className="mt-3 block text-sm font-bold">
            Question
            <textarea required className="mt-1 w-full rounded-xl border px-3 py-2" rows={3} value={draft.content} onChange={(event) => setDraft({ ...draft, content: event.target.value })} />
          </label>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {draft.answers.map((answer, index) => (
              <label key={index} className="block text-sm font-bold">
                Answer {['A', 'B', 'C', 'D'][index]}
                <input
                  required
                  className="mt-1 w-full rounded-xl border px-3 py-2"
                  value={answer.content}
                  onChange={(event) => {
                    const answers = draft.answers.map((item, itemIndex) => itemIndex === index ? { ...item, content: event.target.value } : item);
                    setDraft({ ...draft, answers });
                  }}
                />
                <span className="mt-1 flex items-center gap-2 font-semibold">
                  <input
                    type="radio"
                    name="correct"
                    checked={answer.isCorrect}
                    onChange={() => {
                      setDraft({
                        ...draft,
                        answers: draft.answers.map((item, itemIndex) => ({ ...item, isCorrect: itemIndex === index })),
                      });
                    }}
                  />
                  Correct answer
                </span>
              </label>
            ))}
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-bold">
              Time limit (seconds)
              <input
                type="number"
                min={5}
                max={180}
                required
                className="mt-1 w-full rounded-xl border px-3 py-2"
                value={draft.duration}
                onChange={(event) => setDraft({ ...draft, duration: Number(event.target.value) })}
              />
            </label>
            <label className="flex items-end gap-2 text-sm font-bold">
              <input type="checkbox" checked={draft.doublePoints} onChange={(event) => setDraft({ ...draft, doublePoints: event.target.checked })} />
              Assign Double Points x2 to this question
            </label>
          </div>
          <label className="mt-3 block text-sm font-bold">
            Explanation (optional)
            <textarea className="mt-1 w-full rounded-xl border px-3 py-2" rows={2} value={draft.explanation} onChange={(event) => setDraft({ ...draft, explanation: event.target.value })} />
          </label>
          {error && <p className="mt-3 font-bold text-rose-700">{error}</p>}
          <button disabled={busy} className="mt-4 rounded-2xl bg-indigo-600 px-4 py-3 font-bold text-white disabled:opacity-50">
            Save question
          </button>
        </form>
      </div>
    </div>
  );
}
