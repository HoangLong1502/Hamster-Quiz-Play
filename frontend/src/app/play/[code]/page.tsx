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

  if (!player) {
    return (
      <main className="garden-sky grid min-h-dvh place-items-center px-4 font-extrabold text-ink">
        Loading your game…
      </main>
    );
  }
  return <PlayScreen roomCode={code} token={player.token} displayName={player.displayName} />;
}
