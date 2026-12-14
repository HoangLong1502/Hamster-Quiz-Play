'use client';

import { useEffect, useRef, useState } from 'react';
import { getVolume, loadMute, setVolume, startMusic } from '@/lib/sounds';

export function VolumeControl({ className, compact = false }: { className: string; compact?: boolean }) {
  const [level, setLevel] = useState(75);
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    loadMute();
    setLevel(Math.round(getVolume() * 100));
    startMusic();
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const close = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    window.addEventListener('pointerdown', close);
    return () => window.removeEventListener('pointerdown', close);
  }, [open]);

  function commit(next: number) {
    const clamped = Math.min(100, Math.max(0, next));
    setLevel(clamped);
    setVolume(clamped / 100);
    startMusic();
  }

  return (
    <div ref={root} className="relative shrink-0" data-testid="volume-control">
      <button
        type="button"
        className={className}
        aria-expanded={open}
        aria-label={level === 0 ? 'Music muted' : `Music volume ${level} percent`}
        onClick={() => setOpen((value) => !value)}
      >
        <span className={compact ? 'sm:hidden' : ''}>{level === 0 ? (compact ? 'Off' : 'Muted') : `♪ ${level}`}</span>
        {compact && <span className="hidden sm:inline">{level === 0 ? 'Muted' : `♪ ${level}`}</span>}
      </button>
      {open && (
        <div className="absolute right-0 top-[calc(100%+0.35rem)] z-40 w-40 rounded-2xl bg-white p-3 text-ink shadow-cabinet">
          <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Music</div>
          <input
            className="mt-2 h-2 w-full accent-[#d17b2a]"
            type="range"
            min={0}
            max={100}
            value={level}
            aria-label="Volume"
            onChange={(event) => commit(Number(event.target.value))}
          />
          <div className="mt-2 flex items-center justify-between gap-2">
            <button type="button" className="rounded-full bg-slate-100 px-3 py-1 text-sm font-bold" aria-label="Decrease volume" onClick={() => commit(level - 10)}>
              −
            </button>
            <span className="font-display text-lg leading-none">{level}</span>
            <button type="button" className="rounded-full bg-[#ffe7c2] px-3 py-1 text-sm font-bold" aria-label="Increase volume" onClick={() => commit(level + 10)}>
              +
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
