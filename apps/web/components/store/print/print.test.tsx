import type { PrintSpec } from '@rp/shared/print';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Bench } from './bench';
import { FileField } from './file-field';
import { PrintedBook } from './printed-book';

const SPEC: PrintSpec = {
  pages: 200,
  size: 'A5',
  binding: 'paperback',
  interior: 'bw',
  paper: '80w',
  finish: 'matte',
  copies: 1,
};
const bench = (over: Partial<PrintSpec> = {}, title = '') =>
  renderToStaticMarkup(<Bench spec={{ ...SPEC, ...over }} title={title} />);

describe('Bench', () => {
  it('has the title typed on the cover, and "Your book" until then', () => {
    expect(bench()).toContain('>Your book</span>');
    expect(bench({}, 'Letters from Multan')).toContain('>Letters from Multan</span>');
    expect(bench({}, 'میرا سفر نامہ')).toMatch(/dir="rtl"[^>]*><span lang="ur"/);
  });
  it('says how many copies there are once there is more than one, even when the pile can’t show them all', () => {
    expect(bench()).not.toContain('copies</text>');
    expect(bench({ copies: 1000 })).toContain('>1,000 copies</text>');
  });
  it('is one picture to screen readers', () => {
    expect(bench()).toMatch(/<svg[^>]*role="img" aria-label="Drawing: your book as you have chosen it/);
  });
});

describe('PrintedBook', () => {
  it('is hidden from screen readers: its details are written beside it', () => {
    expect(renderToStaticMarkup(<PrintedBook spec={SPEC} title="My thesis" />)).toMatch(/^<div aria-hidden="true"/);
  });
});

describe('FileField', () => {
  it('ties its hint and error to the file input', () => {
    const field = (error?: string) =>
      renderToStaticMarkup(
        <FileField
          id="interior"
          label="Inside pages (PDF)"
          hint="One PDF."
          choose="Choose a PDF"
          accept=".pdf"
          error={error}
        />,
      );
    expect(field()).toMatch(/<label for="interior"[^>]*>Inside pages \(PDF\)<\/label>/);
    expect(field()).toMatch(/<input[^>]*type="file"[^>]*aria-describedby="interior-hint"/);
    expect(field('Choose the PDF')).toMatch(/aria-invalid="true"[^>]*aria-describedby="interior-hint interior-error"/);
  });
});
