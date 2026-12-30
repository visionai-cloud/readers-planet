'use client';

import { orderLabel, type TrackedOrder } from '@rp/shared/checkout';
import type { CSSProperties, Ref } from 'react';
import { journey, orderHeadline, stampOf, trackMoney, type JourneyStep } from '@/lib/tracking';
import { cn } from '@/lib/utils';
import { showToast } from '../toast';
import styles from './date-card.module.css';

const SAID = { done: 'done', now: 'now', next: 'next', upcoming: 'to come', cancelled: null };

/**
 * An order's journey as the date card of a library book: it lives in a pocket inside the back cover, and comes out
 * once the order is found, with a date stamped for each step. Until then (`order` null) it is only a picture.
 */
export function DateCard({
  order,
  headingRef,
  className,
}: {
  order: TrackedOrder | null;
  /** The order's heading, which takes focus once it is found. */
  headingRef?: Ref<HTMLHeadingElement>;
  className?: string;
}) {
  if (!order) {
    return (
      <div
        role="img"
        aria-label="Drawing: a library book open at its back cover, with a date card waiting in its pocket"
        className={cn(styles.cover, className)}
      >
        <div className={styles.window}>
          <div className={cn(styles.card, styles.waiting)}>
            <div className={styles.columns}>
              <span>Step</span>
              <span>Date</span>
            </div>
            <i />
            <i />
          </div>
          <div className={styles.pocket}>
            <p className={styles.pocketLabel}>
              <b>Readers Planet</b>
            </p>
          </div>
        </div>
      </div>
    );
  }
  const money = trackMoney(order);
  const { deliveredAt } = order.progress;
  // Cancelled, or back with us: it isn't on its way to anyone.
  const address = order.status === 'CANCELLED' ? 'Ordered by' : deliveredAt ? 'Delivered to' : 'Delivering to';
  return (
    <section aria-labelledby="tracked" className={cn(styles.cover, className)}>
      <div className={styles.window}>
        {/* A new order is a new card: it comes out of the pocket again. */}
        <div key={order.number} className={cn(styles.card, styles.out)}>
          <h2 id="tracked" ref={headingRef} tabIndex={-1} className={styles.title}>
            Order <span translate="no">{orderLabel(order.number)}</span>
          </h2>
          <p className={styles.headline}>{orderHeadline(order)}</p>
          <ol aria-label="Where your order is" className={styles.steps}>
            {journey(order).map((step, i) => (
              <Step key={step.label} step={step} n={i} />
            ))}
          </ol>
          {money && (
            <p className={styles.money}>
              <span>{money.label}</span> <strong>{money.amount}</strong>
            </p>
          )}
        </div>
        <div className={styles.pocket}>
          <p className={styles.pocketLabel}>
            <span>{address}</span>
            <b>
              {order.firstName}, {order.area}, {order.city}
            </b>
          </p>
        </div>
      </div>
    </section>
  );
}

/** One line of the card: the step, and its date stamped beside it (a dotted place for one still to come). */
function Step({ step, n }: { step: JourneyStep; n: number }) {
  const stamp = step.at ? stampOf(step.at) : null;
  // A step under way is now; one we still wait for is next.
  const said = SAID[step.state === 'current' ? (stamp ? 'now' : 'next') : step.state];
  return (
    <li
      aria-current={step.state === 'current' ? 'step' : undefined}
      data-state={step.state}
      className={styles.step}
      style={{ '--n': n } as CSSProperties}
    >
      <div className="min-w-0">
        <p className={styles.label}>
          <span className="whitespace-nowrap">{step.label}</span>
          {said && <span className="sr-only"> ({said})</span>}
          {step.state === 'current' && (
            <span aria-hidden className={styles.now}>
              {stamp ? 'Now' : 'Next'}
            </span>
          )}
        </p>
        {step.note && <p className={styles.note}>{step.note}</p>}
        {step.trackingNo && <TrackingNumber value={step.trackingNo} />}
      </div>
      {stamp ? (
        <time dateTime={step.at!} className={styles.stamp}>
          <span>{stamp.day}</span> <small>{stamp.time}</small>
        </time>
      ) : (
        <span aria-hidden className={styles.place} />
      )}
    </li>
  );
}

/** The courier's number for the parcel, to look up on the courier's own site. */
function TrackingNumber({ value }: { value: string }) {
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      showToast({ text: 'Tracking number copied', done: true });
    } catch {
      // No clipboard on an http address, or permission refused: say so, never pretend.
      showToast({ text: 'Couldn’t copy it. Press and hold the number to copy.', done: false });
    }
  };
  return (
    <p className={styles.tracking}>
      Tracking number <strong translate="no">{value}</strong>
      <button type="button" onClick={copy}>
        Copy<span className="sr-only"> the tracking number</span>
      </button>
    </p>
  );
}
