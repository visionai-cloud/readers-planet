import Image, { type StaticImageData } from 'next/image';
import { CheckIcon } from 'lucide-react';
import confirm from '@/assets/art/step-confirm.webp';
import order from '@/assets/art/step-order.webp';
import pack from '@/assets/art/step-pack.webp';
import pay from '@/assets/art/step-pay.webp';
import type { ProgressStep } from '@/lib/tracking';
import { cn } from '@/lib/utils';
import { OrderProgress } from './order-progress';

const ART: StaticImageData[] = [order, confirm, pack, pay];
const SAID = { done: ' (done)', current: ' (now)', upcoming: ' (to come)', cancelled: '' };

/**
 * An order's four steps with the home page's drawings: ticked when done, ringed now, pale while to come. An order that
 * was cancelled or came back has other steps: those are the timeline.
 */
export function OrderSteps({ steps, payOnDelivery }: { steps: ProgressStep[]; payOnDelivery: boolean }) {
  if (steps.length !== ART.length || steps.some((s) => s.state === 'cancelled')) return <OrderProgress steps={steps} />;
  // What the steps still to come will be, where the order has nothing of its own to say yet.
  const toCome = [
    null,
    null,
    'We pack your books and hand them over',
    payOnDelivery ? null : 'Already paid, so nothing to pay at the door',
  ];
  return (
    <ol aria-label="Where your order is" className="grid gap-1 lg:grid-cols-4 lg:gap-[26px]">
      {steps.map((s, i) => (
        <li
          key={s.label}
          aria-current={s.state === 'current' ? 'step' : undefined}
          className={cn(
            'grid grid-cols-[104px_minmax(0,1fr)] items-center gap-x-3.5 rounded-[20px] border-[1.5px] px-3 py-2.5 lg:block lg:px-4 lg:pt-3.5 lg:pb-[18px]',
            s.state === 'current' ? 'border-brand bg-brand/4' : 'border-transparent',
          )}
        >
          <Image
            src={ART[i]!}
            alt=""
            sizes="(min-width: 1024px) 260px, 104px"
            className={cn('h-auto w-full', s.state === 'upcoming' && 'opacity-60')}
          />
          <div className="min-w-0 lg:mt-3.5">
            <p className="font-serif text-lg leading-[1.2] font-[640] lg:text-xl">
              {s.state === 'done' && (
                <span
                  aria-hidden
                  className="mr-2 inline-grid size-5 place-items-center rounded-full bg-ok align-[-3px] text-surface"
                >
                  <CheckIcon className="size-3.5" strokeWidth={3.4} />
                </span>
              )}
              {s.label}
              <span className="sr-only">{SAID[s.state]}</span>
            </p>
            {(s.detail ?? toCome[i]) && (
              <p className="mt-1 text-[15px] break-words text-ink-3 lg:text-base">{s.detail ?? toCome[i]}</p>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}
