import type { ReactNode } from 'react';
import { LogoMark } from '@/components/store/logo';
import { cn } from '@/lib/utils';
import styles from './reader-card.module.css';

/**
 * A library's reader's card: the account, as an object. `rows` are written on it; an empty one is a dotted line. On the
 * sign-in page it repeats the form beside it, so there it is hidden from screen readers (`picture`).
 */
export function ReaderCard({
  rows,
  picture = false,
  small = false,
  children,
  className,
}: {
  rows: { label: string; value: string }[];
  picture?: boolean;
  /** In the account's menu. */
  small?: boolean;
  /** Printed under the lines. */
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn(styles.card, small && styles.small, className)}>
      <div aria-hidden className={styles.band}>
        <LogoMark className={styles.planet} />
        <span translate="no">Readers Planet</span>
        <span className={styles.kind}>Reader’s card</span>
      </div>
      <dl aria-hidden={picture || undefined} className={styles.rows}>
        {rows.map((r) => (
          <div key={r.label}>
            <dt className={small ? 'sr-only' : undefined}>{r.label}</dt>
            <dd data-empty={!r.value.trim() || undefined}>{r.value}</dd>
          </div>
        ))}
      </dl>
      {children}
      <div aria-hidden className={styles.foot}>
        <span className={styles.barcode} />
        <span className={styles.seal} />
      </div>
    </div>
  );
}
