'use client';

import { useParams } from 'next/navigation';
import { QuizEditor } from '@/components/admin/QuizEditor';

export default function QuizPage() {
  const params = useParams<{ id: string }>();
  return <QuizEditor quizId={params.id} />;
}
