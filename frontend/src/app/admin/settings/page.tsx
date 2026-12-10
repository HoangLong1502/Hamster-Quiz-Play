'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';

export default function SettingsPage() {
  const [url, setUrl] = useState('');
  const [current, setCurrent] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [doubleOn, setDoubleOn] = useState(true);

  useEffect(() => {
    api<{ url: string | null; error: string | null }>('/settings').then((data) => {
      setCurrent(data.url);
      setError(data.error);
      if (data.url) setUrl(data.url);
    }).catch((reason: Error) => setError(reason.message));
    api<{ isActive: boolean }[]>('/powerups').then((rows) => {
      const row = rows.find((item) => (item as { type?: string }).type === 'double_points') as { isActive: boolean } | undefined;
      if (row) setDoubleOn(row.isActive);
    }).catch(() => undefined);
  }, []);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setMessage(null);
    try {
      const saved = await api<{ url: string }>('/settings/public-url', { method: 'PUT', body: JSON.stringify({ url }) });
      setCurrent(saved.url);
      setError(null);
      setMessage('Public URL saved. New rooms will put this address in the QR code.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not save the URL.');
    }
  }

  async function toggle() {
    const next = !doubleOn;
    await api('/settings/powerups/double-points', { method: 'PUT', body: JSON.stringify({ isActive: next }) });
    setDoubleOn(next);
  }

  return (
    <div className="max-w-2xl space-y-4">
      <h1 className="font-display text-4xl">Settings</h1>
      <form onSubmit={save} className="rounded-3xl bg-white p-5 shadow-sm">
        <h2 className="font-display text-2xl">Public application URL</h2>
        <p className="mt-1 text-sm text-slate-600">
          QR codes use this origin so players on other networks can join. Localhost and private IP addresses are rejected.
        </p>
        <input className="mt-3 w-full rounded-xl border px-3 py-2" value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://quiz.school.edu" />
        {current && <p className="mt-2 text-sm font-bold text-emerald-700">Current: {current}</p>}
        {message && <p className="mt-2 text-sm font-bold">{message}</p>}
        {error && <p className="mt-2 text-sm font-bold text-rose-700">{error}</p>}
        <button className="mt-4 rounded-2xl bg-slate-900 px-4 py-3 font-bold text-white">Save URL</button>
      </form>
      <section className="rounded-3xl bg-white p-5 shadow-sm">
        <h2 className="font-display text-2xl">Double Points</h2>
        <p className="mt-1 text-sm text-slate-600">Master switch for the only power-up. Questions still need it assigned in the editor.</p>
        <button type="button" onClick={() => void toggle()} className={`mt-3 rounded-full px-4 py-2 font-bold ${doubleOn ? 'bg-fuchsia-600 text-white' : 'bg-slate-200'}`}>
          {doubleOn ? 'Enabled' : 'Disabled'}
        </button>
      </section>
    </div>
  );
}
