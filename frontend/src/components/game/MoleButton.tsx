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
  flee = false,
  drift = false,
  onHit,
}: {
  label: string;
  content: string;
  index: number;
  disabled: boolean;
  tone: 'idle' | 'correct' | 'wrong' | 'reveal' | 'dim';
  pop: 'rise' | 'hide';
  flee?: boolean;
  drift?: boolean;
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
      data-flee={flee ? 'true' : 'false'}
      data-drift={drift ? 'true' : 'false'}
      className={`group h-full w-full bg-transparent p-0 text-center disabled:cursor-default ${
        flee ? 'answer-flee' : drift ? `answer-drift answer-drift-${index % 4}` : ''
      } ${disabled ? '' : 'hammer-cursor'} ${tone === 'dim' ? 'opacity-45' : ''}`}
    >
      <div className="relative mx-auto flex h-full min-h-0 w-full max-w-md flex-col sm:h-64">
        <span
          className={`relative z-30 mx-1 mb-1 block break-words rounded-xl border-2 px-1.5 py-1 text-left text-[12px] font-extrabold leading-snug shadow sm:mx-4 sm:rounded-2xl sm:px-3 sm:py-1.5 sm:text-base ${
            hit
              ? 'border-emerald-500 bg-emerald-50 text-emerald-900'
              : missed
                ? 'border-rose-400 bg-rose-50 text-rose-800'
                : 'border-[#efd3a4] bg-white text-ink'
          }`}
        >
          <span className="mr-1 inline-grid h-4 w-4 place-items-center rounded-full bg-sky-500 align-middle text-[10px] text-white sm:h-6 sm:w-6 sm:text-xs">
            {label}
          </span>
          {content}
        </span>
        <div className="relative min-h-[4.5rem] flex-1 sm:min-h-0">
        <div className="pointer-events-none absolute inset-x-[18%] bottom-1 z-0 h-8 rounded-[50%] bg-[#e6c39a] shadow-[0_4px_0_#8a6244] sm:bottom-2 sm:h-14 sm:shadow-[0_7px_0_#8a6244]" />
        <div className="pointer-events-none absolute inset-x-[24%] bottom-3 z-0 h-4 rounded-[50%] bg-[#3b2618] sm:bottom-5 sm:h-7" />
        <div className="absolute inset-x-[8%] bottom-4 top-0 z-10 overflow-hidden sm:inset-x-[14%] sm:bottom-6">
          <div className={`absolute inset-x-0 bottom-0 flex flex-col items-center ${motion}`} style={delay}>
            <MoleFace bow={BOWS[index % BOWS.length]} surprised={missed} happy={hit} />
          </div>
        </div>
        <div className="pointer-events-none absolute inset-x-[18%] bottom-1 z-20 h-4 overflow-hidden sm:bottom-2 sm:h-7">
          <div className="absolute inset-x-0 bottom-0 h-8 rounded-[50%] bg-[#e6c39a] sm:h-14" />
        </div>
        {swinging && <Hammer />}
        </div>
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
    <svg viewBox="0 0 120 92" className="relative z-10 h-14 w-[4.5rem] sm:h-32 sm:w-40" aria-hidden>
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
