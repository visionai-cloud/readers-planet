import Image, { type StaticImageData } from 'next/image';
import type { ReactNode } from 'react';

/** A list in the account with nothing in it yet: what will be there, and how to start (`children`). */
export function AccountEmpty({
  drawing,
  title,
  text,
  children,
}: {
  drawing: StaticImageData;
  title: string;
  text: string;
  children?: ReactNode;
}) {
  return (
    <section className="flex flex-col items-center rounded-3xl bg-soft px-6 py-10 text-center">
      {/* The print drawing runs off its right side: let it fade there. */}
      <Image src={drawing} alt="" sizes="220px" className="h-auto w-[220px] mask-r-from-88% mix-blend-multiply" />
      <h2 className="mt-4 font-serif text-2xl leading-tight font-[650] lg:text-[27px]">{title}</h2>
      <p className="mt-2 mb-5 max-w-[420px] text-balance text-ink-3">{text}</p>
      {children}
    </section>
  );
}
