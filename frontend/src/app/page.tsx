import Link from 'next/link';

export default function HomePage() {
  return (
    <main className="arcade-sky flex min-h-dvh items-center justify-center px-4 py-10">
      <section className="cabinet max-w-xl px-6 py-8 text-center">
        <p className="text-sm font-extrabold uppercase tracking-[0.2em] text-clay">Whack-a-mole quiz</p>
        <h1 className="font-display mt-2 text-5xl text-ink">QuizPlay</h1>
        <p className="mt-3 text-lg font-bold">
          Join with the room QR code, enter your name, and hit the mole with the right answer.
        </p>
        <Link href="/admin/login" className="mt-6 inline-block rounded-2xl bg-ink px-5 py-3 font-bold text-gold">
          Admin login
        </Link>
      </section>
    </main>
  );
}
