'use client';

import { useParams } from 'next/navigation';
import { LiveSession } from '@/components/admin/LiveSession';

export default function SessionPage() {
  const params = useParams<{ id: string }>();
  return <LiveSession sessionId={params.id} />;
}
