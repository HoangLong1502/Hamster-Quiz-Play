import type { Metadata, Viewport } from 'next';
import { Nunito } from 'next/font/google';
import { NgrokFix } from '@/components/NgrokFix';
import './globals.css';

const body = Nunito({ subsets: ['latin', 'latin-ext', 'vietnamese'], weight: ['500', '600', '700', '800'], variable: '--font-body' });

export const metadata: Metadata = {
  title: 'QuizPlay',
  description: 'Multiplayer whack-a-mole quiz',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#7ec8ff',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={body.variable}>
        <NgrokFix />
        {children}
      </body>
    </html>
  );
}
