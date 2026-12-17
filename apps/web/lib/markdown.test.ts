import { describe, expect, it } from 'vitest';
import { parseBlocks, parseInline } from './markdown';

describe('parseBlocks', () => {
  it('reads headings, paragraphs and lists, joining wrapped lines', () => {
    expect(
      parseBlocks(
        '## Returns\n\nWithin 7 days of delivery,\nunread and in the wrapping.\n\n- Wrong book\n- Damaged in delivery\n\n### How\n1. Message us\n2. Send it back',
      ),
    ).toEqual([
      { type: 'h2', text: 'Returns' },
      { type: 'p', text: 'Within 7 days of delivery, unread and in the wrapping.' },
      { type: 'ul', items: ['Wrong book', 'Damaged in delivery'] },
      { type: 'h3', text: 'How' },
      { type: 'ol', items: ['Message us', 'Send it back'] },
    ]);
  });

  it('treats a single # as a section heading (the page title is the only h1) and keeps Windows line ends', () => {
    expect(parseBlocks('# Shipping\r\nText')).toEqual([
      { type: 'h2', text: 'Shipping' },
      { type: 'p', text: 'Text' },
    ]);
  });
});

describe('parseInline', () => {
  it('reads bold text and links', () => {
    expect(parseInline('Call **before 5 pm** or see [delivery](/delivery).')).toEqual([
      'Call ',
      { bold: 'before 5 pm' },
      ' or see ',
      { link: 'delivery', href: '/delivery' },
      '.',
    ]);
  });

  it('links only to the store’s own pages, https, mailto and tel; anything else stays as text', () => {
    expect(parseInline('[a](https://x.pk) [b](mailto:a@b.pk) [c](tel:+923001234567)')).toEqual([
      { link: 'a', href: 'https://x.pk' },
      ' ',
      { link: 'b', href: 'mailto:a@b.pk' },
      ' ',
      { link: 'c', href: 'tel:+923001234567' },
    ]);
    expect(parseInline('[x](javascript:alert(1)) [y](//evil.example) [z](data:text/html,hi)')).toEqual([
      '[x](javascript:alert(1)) [y](//evil.example) [z](data:text/html,hi)',
    ]);
  });

  it('leaves HTML as plain text (React escapes it)', () => {
    expect(parseInline('<script>alert(1)</script>')).toEqual(['<script>alert(1)</script>']);
  });
});
