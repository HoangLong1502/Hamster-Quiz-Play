'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';

const links = [
  { href: '/admin', label: 'Dashboard' },
  { href: '/admin/quizzes', label: 'Quizzes' },
  { href: '/admin/sessions', label: 'Sessions' },
  { href: '/admin/settings', label: 'Settings' },
];

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [email, setEmail] = useState('');

  useEffect(() => {
    const token = localStorage.getItem('quizplay-admin-token');
    if (!token) {
      router.replace('/admin/login');
      return;
    }
    api<{ email: string }>('/auth/me')
      .then((admin) => setEmail(admin.email))
      .catch(() => {
        localStorage.removeItem('quizplay-admin-token');
        router.replace('/admin/login');
      });
  }, [router]);

  return (
    <div className="admin-surface min-h-screen bg-slate-100 text-slate-900">
      <div className="lg:grid lg:grid-cols-[240px_minmax(0,1fr)]">
        <aside className="bg-slate-950 text-white lg:min-h-screen">
          <div className="px-4 py-5">
            <Link href="/admin" className="font-display text-2xl text-gold">QuizPlay</Link>
            <p className="text-xs text-white/60">Host console</p>
          </div>
          <nav className="flex gap-2 overflow-x-auto px-3 pb-4 lg:block lg:space-y-1 lg:px-3">
            {links.map((link) => {
              const active = pathname === link.href || (link.href !== '/admin' && pathname.startsWith(link.href));
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`block whitespace-nowrap rounded-xl px-3 py-2 text-sm font-bold ${active ? 'bg-white text-slate-950' : 'text-white/80 hover:bg-white/10'}`}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>
          <div className="hidden px-4 pb-6 text-xs text-white/50 lg:block">
            <div className="truncate">{email}</div>
            <button
              type="button"
              className="mt-2 font-bold text-white"
              onClick={() => {
                localStorage.removeItem('quizplay-admin-token');
                router.replace('/admin/login');
              }}
            >
              Log out
            </button>
          </div>
        </aside>
        <div className="px-4 py-5 sm:px-8">{children}</div>
      </div>
    </div>
  );
}
