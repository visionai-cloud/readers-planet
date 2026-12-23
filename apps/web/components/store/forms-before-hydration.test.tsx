import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { AddressBook } from './account/address-book';
import { TrackForm } from './checkout/track-form';
import { JobFiles } from './print/job-files';
import { PrintRequestForm } from './print/print-request-form';
import { RequestForm } from './request-form';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: () => {}, refresh: () => {}, push: () => {} }),
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(),
}));

/** Every submit button in the server's HTML. */
const submits = (html: string) => html.match(/<button[^>]*type="submit"[^>]*>/g) ?? [];

describe('the store’s forms', () => {
  // Sent before the page's script runs they'd go as a plain GET, with the phone number, address or order number in the
  // address bar, the browser's history and the server's logs, and nothing saved.
  it('can’t be sent before the page’s script runs', () => {
    for (const html of [
      renderToStaticMarkup(<TrackForm />),
      renderToStaticMarkup(<RequestForm />),
      renderToStaticMarkup(<PrintRequestForm spec={{} as never} priceOk whatsapp={null} summary="A4, 120 pages" />),
      renderToStaticMarkup(<JobFiles number={2001} token="t" has={{ interior: false, cover: false }} />),
      renderToStaticMarkup(
        <AddressBook initial={[]} cities={['Lahore']} defaults={{ name: 'Sana', phone: '+923001234567' }} />,
      ),
    ]) {
      expect(submits(html).length).toBeGreaterThan(0);
      for (const button of submits(html)) expect(button).toContain('disabled=""');
    }
  });
});
