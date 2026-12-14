export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center gap-4 px-4 py-16">
      <h1 className="font-serif text-4xl leading-tight font-bold">Readers Planet</h1>
      <p className="text-ink-2 text-lg">Books delivered across Pakistan. The store is being built.</p>
      <p className="text-muted text-sm">
        <span lang="ur" dir="rtl" className="font-urdu">
          کتابیں، پاکستان بھر میں
        </span>
      </p>
    </main>
  );
}
