'use client';

import { usePathname } from 'next/navigation';
import type { MouseEvent } from 'react';
import { hasOwnChrome } from '@/lib/chrome';
import { WHATSAPP_GREETING, WHATSAPP_TOPIC, whatsappHref, whatsappText } from '@/lib/store';
import { cn } from '@/lib/utils';
import { WhatsAppGlyph } from './whatsapp-glyph';

/**
 * The floating WhatsApp button: round on phones, the "Chat on WhatsApp" pill on desktop. The message starts with what
 * the shopper is looking at when the page names it (a book page: its title, author, edition and ISBN), read when the
 * button is pressed so it always matches the page. Shown only when a number is set; not on the checkout on desktop,
 * where the header has it and it would lie over the total.
 */
export function WhatsAppButton({ number }: { number: string }) {
  const inHeader = hasOwnChrome(usePathname());
  const withTopic = (e: MouseEvent<HTMLAnchorElement>) => {
    const topic = document.querySelector(`[${WHATSAPP_TOPIC}]`)?.getAttribute(WHATSAPP_TOPIC);
    e.currentTarget.href = whatsappHref(number, whatsappText(topic));
  };
  return (
    <a
      href={whatsappHref(number, WHATSAPP_GREETING)}
      onClick={withTopic}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat on WhatsApp"
      className={cn(
        'fixed right-4 bottom-[calc(20px+env(safe-area-inset-bottom))] z-30 max-lg:[[data-buybar]_&]:bottom-[calc(84px+env(safe-area-inset-bottom))] inline-flex size-14 items-center justify-center gap-2.5 rounded-full bg-whatsapp text-surface shadow-[0_6px_18px_color-mix(in_srgb,var(--color-whatsapp)_35%,transparent)] transition-transform duration-160 ease-spring active:scale-[.94] lg:right-6 lg:bottom-6 lg:h-[54px] lg:w-auto lg:pr-5 lg:pl-4 lg:text-[15px] lg:font-bold lg:shadow-[0_10px_24px_-8px_color-mix(in_srgb,var(--color-ink)_45%,transparent)] lg:hover:brightness-110',
        inHeader && 'lg:hidden',
      )}
    >
      <WhatsAppGlyph className="size-7 lg:size-6" />
      <span aria-hidden className="hidden lg:inline">
        Chat on WhatsApp
      </span>
    </a>
  );
}
