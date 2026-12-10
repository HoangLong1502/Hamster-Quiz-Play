'use client';

import { useEffect, useState } from 'react';
import { playWhack } from '@/lib/sounds';

const BOWS = ['#ff8fab', '#7ad7ff', '#ffe08a', '#d4b3ff'];

export function MoleButton({
  label,
  content,
  index,
  disabled,
  tone,
  pop,
  onHit,
}: {
  label: string;
  content: string;
  index: number;
  disabled: boolean;
  tone: 'idle' | 'correct' | 'wrong' | 'reveal' | 'dim';
  pop: 'rise' | 'hide';
  onHit: () => void;
}) {
  const [swinging, setSwinging] = useState(false);
  const [risen, setRisen] = useState(false);
  const hit = tone === 'correct' || tone === 'reveal';
  const missed = tone === 'wrong';

  useEffect(() => {
    if (pop === 'hide') {
      setRisen(false);
      return undefined;
    }
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) {
      setRisen(true);
      return undefined;
    }
    const timer = window.setTimeout(() => setRisen(true), 980 + index * 110);
    return () => window.clearTimeout(timer);
  }, [index, pop]);

  function click() {
    if (disabled || swinging) return;
    setSwinging(true);
    playWhack();
    window.setTimeout(() => setSwinging(false), 600);
    onHit();
  }

  const motion =
    pop === 'hide'
      ? 'mole-hide'
      : swinging || tone === 'correct'
        ? 'mole-whack'
        : missed
          ? 'mole-shake'
          : risen
            ? 'mole-bob'
            : 'mole-pop';

  const delay = motion === 'mole-pop' ? { animationDelay: `${index * 0.11}s` } : undefined;

  return (
    <button
      type="button"
      data-testid={`mole-${label}`}
      disabled={disabled}
      onClick={click}
      aria-label={`${label}. ${content}`}
      className={`group h-full w-full bg-transparent p-0 text-center disabled:cursor-default ${
        disabled ? '' : 'hammer-cursor'
      } ${tone === 'dim' ? 'opacity-45' : ''}`}
    >
      <div className="relative mx-auto h-full min-h-64 w-full max-w-md">
        <div className="pointer-events-none absolute inset-x-[18%] bottom-2 z-0 h-14 rounded-[50%] bg-[#e6c39a] shadow-[0_7px_0_#8a6244]" />
        <div className="pointer-events-none absolute inset-x-[24%] bottom-5 z-0 h-7 rounded-[50%] bg-[#3b2618]" />
        <div className="absolute inset-x-[14%] bottom-6 top-0 z-10 overflow-hidden">
          <div className={`absolute inset-x-0 bottom-0 flex flex-col items-center ${motion}`} style={delay}>
            <span
              className={`relative z-10 mb-[-18px] max-w-[15rem] rounded-2xl border-2 px-3 py-1.5 text-sm font-extrabold leading-tight shadow sm:text-base ${
                hit
                  ? 'border-emerald-500 bg-emerald-50 text-emerald-900'
                  : missed
                    ? 'border-rose-400 bg-rose-50 text-rose-800'
                    : 'border-[#efd3a4] bg-white text-ink'
              }`}
            >
              <span className="mr-1 inline-grid h-6 w-6 place-items-center rounded-full bg-sky-500 align-middle text-xs text-white">
                {label}
              </span>
              {content}
            </span>
            <MoleFace bow={BOWS[index % BOWS.length]} surprised={missed} happy={hit} />
          </div>
        </div>
        <div className="pointer-events-none absolute inset-x-[18%] bottom-2 z-20 h-7 overflow-hidden">
          <div className="absolute inset-x-0 bottom-0 h-14 rounded-[50%] bg-[#e6c39a]" />
        </div>
        {swinging && <Hammer />}
      </div>
    </button>
  );
}

function Hammer() {
  return (
    <svg viewBox="0 0 64 64" className="hammer-swing pointer-events-none absolute bottom-8 left-6 z-30 h-24 w-24" aria-hidden>
      <path d="M26 22 L54 54" stroke="#6b3f24" strokeWidth="7" strokeLinecap="round" />
      <rect x="2" y="8" width="36" height="16" rx="3" fill="#e85d4c" stroke="#3d2414" strokeWidth="2" transform="rotate(-30 20 16)" />
      <rect x="4" y="10" width="9" height="12" rx="1" fill="#ffd166" transform="rotate(-30 20 16)" />
    </svg>
  );
}

function MoleFace({ bow, surprised, happy }: { bow: string; surprised: boolean; happy: boolean }) {
  return (
    <svg viewBox="0 0 120 92" className="relative z-10 h-28 w-36 sm:h-32 sm:w-40" aria-hidden>
      <ellipse cx="60" cy="58" rx="40" ry="28" fill="#f0b27a" />
      <ellipse cx="60" cy="62" rx="28" ry="18" fill="#ffe0c2" />
      <ellipse cx="28" cy="36" rx="14" ry="16" fill="#f0b27a" />
      <ellipse cx="92" cy="36" rx="14" ry="16" fill="#f0b27a" />
      <ellipse cx="28" cy="38" rx="7" ry="9" fill="#ffd0dc" />
      <ellipse cx="92" cy="38" rx="7" ry="9" fill="#ffd0dc" />
      <path d="M38 22 Q60 6 82 22 Q60 14 38 22" fill={bow} />
      <circle cx="48" cy="56" r="5" fill="#1b1024" />
      <circle cx="72" cy="56" r="5" fill="#1b1024" />
      <circle cx="49.5" cy="54.5" r="1.5" fill="white" />
      <circle cx="73.5" cy="54.5" r="1.5" fill="white" />
      <ellipse cx="60" cy="66" rx="6" ry="4" fill="#e07a7a" />
      {surprised ? (
        <ellipse cx="60" cy="76" rx="6" ry="5" fill="#1b1024" />
      ) : (
        <path d={happy ? 'M50 74 Q60 84 70 74' : 'M50 76 Q60 80 70 76'} fill="none" stroke="#1b1024" strokeWidth="2" strokeLinecap="round" />
      )}
      <ellipse cx="24" cy="70" rx="9" ry="6" fill="#ffe0c2" />
      <ellipse cx="96" cy="70" rx="9" ry="6" fill="#ffe0c2" />
    </svg>
  );
}
