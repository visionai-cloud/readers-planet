import type { StoreContent } from '@rp/shared/content';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HelpBody } from '@/components/store/help-body';
import { Guide } from './guide';
import { ZoneParcels } from './zone-parcels';

vi.mock('next/link', async (original) => ({
  ...(await original<object>()),
  useLinkStatus: () => ({ pending: false }),
}));
afterEach(() => vi.unstubAllEnvs());

const content = (over: Partial<StoreContent['settings']> = {}, pages: StoreContent['pages'] = []) =>
  ({ settings: { supportEmail: null, supportHours: null, ...over }, pages }) as unknown as StoreContent;
const guide = (c: StoreContent, path = '/help/returns') =>
  renderToStaticMarkup(
    <Guide title="Returns" path={path} content={c}>
      <p>Text</p>
    </Guide>,
  );
const PAGES = [
  { slug: 'returns', title: 'Returns' },
  { slug: 'contact', title: 'Contact us' },
] as StoreContent['pages'];

describe('Guide (the help pages)', () => {
  it('has a tab for every page, the open one marked, at the side and in the phones’ list', () => {
    const html = guide(content({}, PAGES));
    expect(html.match(/<a [^>]*aria-current="page"[^>]*>Returns/g)).toHaveLength(2);
    for (const href of ['/help/contact', '/delivery', '/track']) expect(html).toContain(`href="${href}"`);
    expect(html).toMatch(/<details[^>]*><summary>Help topics/);
  });

  it('says how to ask the shop, with only what staff have set', () => {
    vi.stubEnv('WHATSAPP_NUMBER', '0300 1234567');
    const html = guide(content({ supportEmail: 'help@example.pk', supportHours: 'Mon–Sat' }, PAGES));
    expect(html).toContain('Questions about this?');
    expect(html).toMatch(/WhatsApp 0300[ -]?1234567 or email help@example\.pk, Mon–Sat/);
    expect(html).toContain('>Contact us</a>');
  });

  it('leaves the question box out when there is no way to ask, and Contact us off its own page', () => {
    vi.stubEnv('WHATSAPP_NUMBER', '');
    expect(guide(content())).not.toContain('Questions about this?');
    vi.stubEnv('WHATSAPP_NUMBER', '0300 1234567');
    const contact = guide(content({}, PAGES), '/help/contact');
    expect(contact.split('Questions about this?')[1]).not.toContain('Contact us');
  });
});

describe('HelpBody', () => {
  const body = '## One\n\nText.\n\n## Two\n\n- a\n- b\n\n## Three\n\nMore.';
  it('keeps the admin’s preview as it was, whatever the store’s own pages look like', () => {
    const html = renderToStaticMarkup(<HelpBody body={body} />);
    expect(html).toMatch(
      /^<nav aria-label="On this page" class="rounded-xl border border-line bg-surface px-5 py-\[18px\]">/,
    );
    expect(html).toContain('<h2 id="one" class="scroll-mt-6 font-serif pt-2 text-[22px] font-semibold">One</h2>');
    expect(html).toContain('<p class="leading-[1.7] text-ink-2">Text.</p>');
    expect(html).toContain('<ul class="flex flex-col leading-[1.6] text-ink-2 gap-1.5 pl-5 list-disc">');
    expect(html).toContain('<ol class="mt-2.5 list-decimal gap-x-8 pl-5 text-[15px] sm:columns-2">');
  });
  it('has the same words on the store’s pages', () => {
    const words = (html: string) => html.replace(/<[^>]+>/g, '|').replace(/\|+/g, '|');
    expect(words(renderToStaticMarkup(<HelpBody body={body} look="guide" />))).toBe(
      words(renderToStaticMarkup(<HelpBody body={body} />)),
    );
  });
});

describe('ZoneParcels (the delivery page)', () => {
  it('names a zone by its cities, never by the name staff gave it', () => {
    const zone = {
      name: 'Zone B',
      cities: ['Lahore'],
      etaMinDays: 1,
      etaMaxDays: 2,
      firstKgPaisa: 15_000,
      extraKgPaisa: 5_000,
      freeOverPaisa: 300_000,
      codAllowed: true,
    };
    const html = renderToStaticMarkup(
      <ZoneParcels zones={[zone, { ...zone, name: 'Zone C', cities: [], codAllowed: false }] as never} />,
    );
    expect(html).not.toMatch(/Zone [BC]/);
    expect(html).toContain('Everywhere else in Pakistan');
    expect(html).toContain('Usually 1–2 days');
    expect(html).toContain('Bank transfer, before we send it');
  });
});
