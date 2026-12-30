import type { ReactNode } from 'react';

/** An edition's details on a drawn library catalogue card, stretched to however many there are. */
export function DetailsCard({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <section
      aria-labelledby="details"
      className="relative isolate px-[22px] pt-[18px] pb-[38px] before:absolute before:-inset-x-[6px] before:-inset-y-1 before:-z-10 before:border-solid before:[border-image:url('../assets/art/book/card.webp')_168_40_80_40_fill_stretch] before:[border-width:84px_20px_40px] lg:px-7 lg:pt-5 lg:pb-10"
    >
      <h2 id="details" className="h-[46px] font-serif text-2xl font-[650] tracking-tight lg:text-[26px]">
        Details
      </h2>
      <dl className="mt-3">
        {rows.map(([name, value]) => (
          <div
            key={name}
            className="grid grid-cols-[92px_minmax(0,1fr)] gap-3.5 border-b border-line px-0.5 py-2.5 last:border-0 lg:grid-cols-[116px_minmax(0,1fr)]"
          >
            <dt className="text-ink-3">{name}</dt>
            <dd className="font-[650] [overflow-wrap:anywhere] tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
