import type { ReactNode } from 'react';

/** A page of the account: its name, large. */
export const AccountTitle = ({ children }: { children: ReactNode }) => (
  <h1 className="font-serif text-[34px] leading-[1.05] font-[650] tracking-[-0.022em] text-balance lg:text-[46px]">
    {children}
  </h1>
);

/** A part of an account page with its own heading, under a line. */
export function AccountSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-5 border-t border-line pt-7 first:border-0 first:pt-0">
      <h2 className="font-serif text-[23px] leading-tight font-[650] tracking-tight lg:text-[27px]">{title}</h2>
      {children}
    </section>
  );
}
