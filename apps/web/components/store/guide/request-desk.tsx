'use client';

import { useState, type FormEvent, type ReactNode } from 'react';
import { RequestForm } from '@/components/store/request-form';
import { inArabicScript } from '@/lib/script';
import { cn } from '@/lib/utils';
import styles from './request-desk.module.css';

/**
 * Asking for a book the shop doesn't have: the form, and beside it the shelf with a gap where the book would stand. Its
 * outline takes the title and author as they are typed; once the request is sent, it is a book.
 */
export function RequestDesk({
  title,
  heading,
  children,
}: {
  /** Filled in already (from a search that found nothing). */
  title?: string;
  heading: ReactNode;
  /** Under the shelf. */
  children: ReactNode;
}) {
  const [book, setBook] = useState({ title: title ?? '', author: '' });
  const [sent, setSent] = useState(false);
  const onInput = (e: FormEvent<HTMLDivElement>) => {
    const { name, value } = e.target as HTMLInputElement;
    if (name === 'title' || name === 'author') setBook((b) => ({ ...b, [name]: value }));
  };
  return (
    <div className="mx-auto grid max-w-[1280px] gap-x-16 px-4 pt-6 pb-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,460px)] lg:grid-rows-[auto_1fr] lg:px-8 lg:pt-8 lg:pb-20 xl:gap-x-24">
      <div className="min-w-0">{heading}</div>
      <div className="mt-3 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:mt-2">
        <WantedBook title={book.title} author={book.author} sent={sent} />
        <div className="max-lg:hidden">{children}</div>
      </div>
      <div className="mt-6 min-w-0 lg:mt-7" onInput={onInput}>
        <RequestForm
          title={title}
          onSent={setSent}
          onAnother={() => {
            setBook({ title: '', author: '' });
            setSent(false);
          }}
        />
      </div>
      <div className="mt-10 lg:hidden">{children}</div>
    </div>
  );
}

/** The shelf and the gap. It only repeats the form: a picture, which screen readers pass by. */
function WantedBook({ title, author, sent }: { title: string; author: string; sent: boolean }) {
  const urdu = inArabicScript(title);
  return (
    <div aria-hidden className={styles.shelf}>
      <div className={styles.book} data-sent={sent || undefined} dir={urdu ? 'rtl' : undefined}>
        <span
          lang={urdu ? 'ur' : undefined}
          className={cn(styles.title, urdu && styles.urdu)}
          data-long={title.trim().length > 32 || undefined}
        >
          {title.trim() || 'The book you’re looking for'}
        </span>
        <span className={styles.author} dir="auto">
          {author.trim()}
        </span>
      </div>
    </div>
  );
}
