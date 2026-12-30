'use client';

import { HeartIcon, MapPinIcon, PackageIcon } from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { ReaderCard } from './reader-card';
import styles from './reader-card.module.css';

const WITH_AN_ACCOUNT = [
  [PackageIcon, 'See every order you’ve placed, and its progress'],
  [MapPinIcon, 'Save addresses for faster checkout'],
  [HeartIcon, 'Keep your wishlist on every device'],
] as const;

/**
 * The library's front desk, for signing in, creating an account and a forgotten password: the page's words and form,
 * and beside them the reader's card, which is written as the name and email are typed.
 */
export function SignInDesk({
  title,
  text,
  benefits = false,
  children,
}: {
  title: string;
  text?: string;
  /** What an account is good for, printed on the card. */
  benefits?: boolean;
  children: ReactNode;
}) {
  const [typed, setTyped] = useState({ name: '', email: '' });
  // What is typed anywhere in the forms here, by its field's name (a browser filling them in types too).
  const onInput = (e: FormEvent<HTMLDivElement>) => {
    const { name, value } = e.target as HTMLInputElement;
    if (name === 'name' || name === 'email') setTyped((t) => ({ ...t, [name]: value }));
  };
  return (
    <div className="mx-auto grid max-w-[1280px] gap-11 px-4 pt-6 pb-14 lg:grid-cols-[minmax(0,460px)_minmax(0,1fr)] lg:gap-16 lg:px-8 lg:pt-8 lg:pb-[84px] xl:gap-24">
      <div className="min-w-0" onInput={onInput}>
        <h1 className="font-serif text-[36px] leading-[1.05] font-[650] tracking-[-0.022em] text-balance lg:text-[50px]">
          {title}
        </h1>
        {text && <p className="mt-3 text-[17px] text-ink-3 lg:mt-4 lg:text-lg">{text}</p>}
        <div className="mt-6 lg:mt-7">{children}</div>
      </div>
      {/* Without the benefits it only repeats the form: a picture, which screen readers pass by. */}
      <aside aria-label="Your reader’s card" aria-hidden={!benefits || undefined} className="min-w-0 lg:pt-3">
        <div className={styles.desk}>
          <ReaderCard
            picture
            rows={[
              { label: 'Name', value: typed.name },
              { label: 'Email', value: typed.email },
            ]}
          >
            {benefits && (
              <>
                <p className="mt-5 text-[14.5px] font-semibold text-ink-3">With an account you can</p>
                <ul className="mt-1.5 grid gap-1.5">
                  {WITH_AN_ACCOUNT.map(([Icon, says]) => (
                    <li key={says} className="flex items-start gap-2.5 leading-snug">
                      <Icon aria-hidden className="mt-0.5 size-[18px] shrink-0 text-brand" strokeWidth={2.1} />
                      {says}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </ReaderCard>
          <div aria-hidden className={styles.counter}>
            <span className={styles.pile} />
            <span className={styles.bell} />
          </div>
        </div>
      </aside>
    </div>
  );
}
