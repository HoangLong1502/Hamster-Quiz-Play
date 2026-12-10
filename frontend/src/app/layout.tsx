import type { Metadata } from 'next';
import { Fredoka, Nunito } from 'next/font/google';
import './globals.css';

const display = Fredoka({ subsets: ['latin', 'latin-ext'], weight: ['500', '600', '700'], variable: '--font-display' });
const body = Nunito({ subsets: ['latin', 'latin-ext'], weight: ['500', '700', '800'], variable: '--font-body' });

export const metadata: Metadata = {
  title: 'QuizPlay',
  description: 'Multiplayer whack-a-mole quiz',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={`${display.variable} ${body.variable}`}>{children}</body>
    </html>
  );
}
