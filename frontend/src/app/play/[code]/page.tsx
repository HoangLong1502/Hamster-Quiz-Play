'use client';

import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { PlayScreen } from '@/components/game/PlayScreen';
import { readPlayer } from '@/lib/api';

export default function PlayPage() {
  const params = useParams<{ code: string }>();
  const router = useRouter();
  const code = String(params.code || '').toUpperCase();
  const [player, setPlayer] = useState<{ token: string; displayName: string } | null>(null);

  useEffect(() => {
    const saved = readPlayer(code);
    if (!saved) {
      router.replace(`/join/${code}`);
      return;
    }
    setPlayer(saved);
  }, [code, router]);

  if (!player) return <main className="arcade-sky grid min-h-dvh place-items-center font-bold text-white">Loading your game…</main>;
  return <PlayScreen roomCode={code} token={player.token} displayName={player.displayName} />;
}
