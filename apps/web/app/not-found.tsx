import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center gap-4 px-4 py-16">
      <h1 className="font-serif text-3xl font-bold">We couldn’t find that page</h1>
      <p className="text-ink-2">The link may be old, or the book may have moved.</p>
      <Link href="/" className="text-ink self-start font-bold underline underline-offset-4">
        Go to the home page
      </Link>
    </main>
  );
}
