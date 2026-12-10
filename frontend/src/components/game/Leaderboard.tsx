'use client';

import { LayoutGroup, motion } from 'framer-motion';
import type { LeaderboardEntry } from '@/lib/types';

const medals = ['bg-amber-200 text-amber-950', 'bg-slate-200 text-slate-800', 'bg-orange-200 text-orange-950'];

export function Leaderboard({
  entries,
  highlightId,
  compact = false,
}: {
  entries: LeaderboardEntry[];
  highlightId?: string | null;
  compact?: boolean;
}) {
  const rows = compact ? entries.slice(0, 5) : entries;
  return (
    <div data-testid="leaderboard" className="rounded-3xl bg-ink/95 p-3 text-white shadow-cabinet">
      <div className="mb-2 flex items-center justify-between px-1">
        <h2 className="font-display text-lg text-gold">Leaderboard</h2>
        <span className="text-xs uppercase tracking-wide text-white/60">Live</span>
      </div>
      <LayoutGroup>
        <ol className="space-y-1.5">
          {rows.length === 0 && <li className="px-2 py-4 text-sm text-white/60">Waiting for players.</li>}
          {rows.map((entry) => {
            const mine = entry.playerId === highlightId;
            return (
              <motion.li
                key={entry.playerId}
                layout
                className={`grid grid-cols-[auto_1fr_auto_auto] items-center gap-2 rounded-2xl px-2 py-2 text-sm ${
                  entry.rank <= 3 ? medals[entry.rank - 1] : 'bg-white/10 text-white'
                } ${mine ? 'outline outline-2 outline-gold' : ''}`}
              >
                <span className="font-display w-6 text-center text-base">{entry.rank}</span>
                <span className="truncate font-extrabold">{entry.displayName}</span>
                <span className="font-display tabular-nums">{entry.score}</span>
                <span className="text-xs opacity-70">{entry.correctCount} ✓</span>
              </motion.li>
            );
          })}
        </ol>
      </LayoutGroup>
    </div>
  );
}
