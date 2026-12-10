'use client';

import { motion } from 'framer-motion';
import type { RankingEntry, ResultsView } from '@/lib/types';

export function ResultsScreen({ results, selfId }: { results: ResultsView; selfId?: string | null }) {
  const you = results.rankings.find((entry) => entry.playerId === selfId) ?? null;
  const podium = [results.rankings[1], results.rankings[0], results.rankings[2]].filter(Boolean) as RankingEntry[];
  const celebrate = Boolean(you && you.rank <= 3);
  return (
    <div className="relative overflow-hidden rounded-[28px] bg-ink px-4 py-6 text-white shadow-cabinet">
      {celebrate && <Confetti />}
      <p className="text-center text-sm uppercase tracking-[0.2em] text-gold">Game over</p>
      <h2 className="font-display mt-1 text-center text-4xl">Final standings</h2>
      <div className={`mt-6 grid items-end gap-2 ${podium.length === 1 ? 'mx-auto max-w-xs grid-cols-1' : 'grid-cols-3'}`}>
        {podium.map((entry) => (
          <motion.div
            key={entry.playerId}
            initial={{ y: 24, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            className={`rounded-t-3xl px-2 py-3 text-center ${
              entry.rank === 1 ? 'bg-amber-300 text-amber-950 min-h-40' : entry.rank === 2 ? 'bg-slate-200 text-slate-900 min-h-32' : 'bg-orange-300 text-orange-950 min-h-28'
            }`}
          >
            <div className="font-display text-3xl">{entry.rank}</div>
            <div className="truncate font-extrabold">{entry.displayName}</div>
            <div className="font-display text-xl">{entry.score}</div>
          </motion.div>
        ))}
      </div>
      {you && (
        <div data-testid="final-score" className="mt-6 rounded-3xl bg-white/10 p-4">
          <h3 className="font-display text-2xl text-gold">{you.displayName}</h3>
          <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
            <Stat label={results.mode === 'duel' ? 'Duel wins' : 'Final score'} value={String(you.score)} />
            <Stat label="Correct answers" value={String(you.correctCount)} />
            <Stat label="Incorrect answers" value={String(you.incorrectCount)} />
            <Stat label="Accuracy" value={`${you.accuracy}%`} />
            <Stat label="Final ranking" value={`#${you.rank}`} />
            <Stat label="Total response time" value={formatSeconds(you.totalResponseTimeMs)} />
          </dl>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-white/60">{label}</dt>
      <dd className="font-display text-2xl">{value}</dd>
    </div>
  );
}

function formatSeconds(ms: number) {
  return `${(ms / 1000).toFixed(1)}s`;
}

function Confetti() {
  const bits = Array.from({ length: 24 }, (_, index) => ({
    id: index,
    left: `${(index * 17) % 100}%`,
    delay: `${(index % 6) * 0.08}s`,
    color: ['#ffd166', '#ff6b6b', '#4cc9f0', '#c77dff', '#80ed99'][index % 5],
  }));
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {bits.map((bit) => (
        <span key={bit.id} className="confetti-bit" style={{ left: bit.left, animationDelay: bit.delay, background: bit.color }} />
      ))}
    </div>
  );
}
